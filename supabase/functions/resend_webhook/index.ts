// Edge Function: resend_webhook
//
// Recebe os eventos de bounce e reclamação do Resend e alimenta a lista de
// supressão (guardiao.supressao_email, migração 0028). Endereço que devolveu
// bounce ou marcou spam NÃO recebe mais nada — e isso é testado na suíte
// teste_envio_email.py (E8).
//
// Segurança: este endpoint é público por natureza (o Resend não fala JWT do
// Supabase), então o deploy usa verify_jwt=false e a autenticação é a
// assinatura Svix do próprio webhook — HMAC-SHA256 sobre "id.timestamp.corpo"
// com o segredo whsec_ do painel do Resend. Sem RESEND_WEBHOOK_SECRET no
// ambiente, o endpoint responde 503 e NÃO processa nada: webhook sem
// verificação seria uma porta para qualquer um suprimir qualquer endereço.
//
// Minimização: o endereço em claro que chega do provedor morre aqui — só o
// sha256 canônico (fn_email_hash) entra no banco.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const webhookSecret = Deno.env.get('RESEND_WEBHOOK_SECRET');
const schema = Deno.env.get('SUPABASE_SCHEMA') ?? 'guardiao';

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
  db: { schema },
});

const EVENTO_MOTIVO: Record<string, string> = {
  'email.bounced': 'bounce',
  'email.complained': 'reclamacao',
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ status: 'erro', mensagem: 'método não suportado' }, 405);
  }
  if (!webhookSecret) {
    console.error('RESEND_WEBHOOK_SECRET ausente — evento descartado sem processar');
    return json({ status: 'erro', mensagem: 'webhook não configurado' }, 503);
  }

  const corpo = await req.text();
  const svixId = req.headers.get('svix-id') ?? '';
  const svixTimestamp = req.headers.get('svix-timestamp') ?? '';
  const svixAssinatura = req.headers.get('svix-signature') ?? '';

  // Janela de 5 minutos contra replay do mesmo evento assinado.
  const idade = Math.abs(Date.now() / 1000 - Number(svixTimestamp));
  if (!svixId || !svixTimestamp || !svixAssinatura || !(idade < 300)) {
    return json({ status: 'erro', mensagem: 'assinatura ausente ou expirada' }, 401);
  }

  const valida = await verificarSvix(webhookSecret, svixId, svixTimestamp, corpo, svixAssinatura);
  if (!valida) {
    console.warn('Webhook com assinatura inválida rejeitado');
    return json({ status: 'erro', mensagem: 'assinatura inválida' }, 401);
  }

  try {
    const evento = JSON.parse(corpo);
    const motivo = EVENTO_MOTIVO[evento?.type];
    if (!motivo) {
      // Evento que não interessa (delivered, opened…): 200 para o Resend não
      // reentregar, sem gravar nada.
      return json({ status: 'ignorado', tipo: evento?.type ?? 'desconhecido' });
    }

    const destinos: string[] = Array.isArray(evento?.data?.to) ? evento.data.to
      : typeof evento?.data?.to === 'string' ? [evento.data.to] : [];

    let suprimidos = 0;
    for (const endereco of destinos) {
      if (typeof endereco !== 'string' || !endereco.includes('@')) continue;
      const hash = await sha256Hex(endereco.trim().toLowerCase());
      const { error } = await supabase.from('supressao_email').upsert(
        { destinatario_hash: hash, motivo, origem: `resend:${evento.type}` },
        { onConflict: 'destinatario_hash', ignoreDuplicates: true },
      );
      if (error) console.error('Falha ao suprimir:', error.message);
      else suprimidos++;
    }

    console.log(`Evento ${evento.type}: ${suprimidos} endereço(s) suprimido(s)`);
    return json({ status: 'ok', motivo, suprimidos });
  } catch (e) {
    console.error('Falha ao processar webhook:', e);
    return json({ status: 'erro', mensagem: 'payload inválido' }, 400);
  }
});

/** Verificação Svix sem dependência externa: HMAC-SHA256(base64) sobre
 *  "id.timestamp.corpo" com o segredo decodificado (após o prefixo whsec_),
 *  comparada em tempo constante com cada assinatura v1 do header. */
async function verificarSvix(
  segredo: string, id: string, timestamp: string, corpo: string, header: string,
): Promise<boolean> {
  const chaveB64 = segredo.startsWith('whsec_') ? segredo.slice(6) : segredo;
  const chave = Uint8Array.from(atob(chaveB64), (c) => c.charCodeAt(0));
  const material = new TextEncoder().encode(`${id}.${timestamp}.${corpo}`);
  const cryptoKey = await crypto.subtle.importKey(
    'raw', chave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, material));
  const esperada = btoa(String.fromCharCode(...mac));

  for (const parte of header.split(' ')) {
    const [versao, assinatura] = parte.split(',', 2);
    if (versao === 'v1' && assinatura && igualConstante(assinatura, esperada)) return true;
  }
  return false;
}

function igualConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
