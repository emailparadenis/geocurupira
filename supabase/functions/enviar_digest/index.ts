// Edge Function: enviar_digest
//
// O sender do plano de email (Sprint 05, Bloco 1). Uma execução = um digest
// por inscrito com os alertas da janela que a abrangência dele cobre, vindos
// prontos de guardiao.fn_digest_email_pendente (migração 0028) — priorização,
// idempotência e supressão são decididas NO BANCO, nunca aqui.
//
// Nasce deployada e inerte (ADR-007), com três portões independentes:
//   1. bearer precisa ser service_role — a anon key é pública por definição;
//   2. guardiao.parametro.envio_email_ativo == 'true';
//   3. RESEND_API_KEY presente no ambiente.
// Sem o 2 ou o 3, opera em MODO SIMULAÇÃO: responde o que ENVIARIA, não grava
// nada e não fala com ninguém. É o que permite o avaliador do edital rodar o
// pipeline inteiro sem credencial (aceite 1.8).
//
// Minimização (aceite 1.7): o email leva identificador do alerta, contexto
// agregado (território, município/UF, distância, data) e links — nunca a
// coordenada exata, nunca dado de quem denunciou.
//
// Invocação: pg_cron via HTTP com o bearer do Vault (DEPLOYMENT §8), ou
// manual com a service key.

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const resendKey = Deno.env.get('RESEND_API_KEY');
const remetente = Deno.env.get('EMAIL_REMETENTE') ?? 'GeoCurupira <alertas@geocurupira.org>';
const replyTo = Deno.env.get('EMAIL_REPLY_TO') ?? 'contato@geocurupira.org';
const basePainel = Deno.env.get('PAINEL_URL') ?? 'https://geocurupira.org';
const schema = Deno.env.get('SUPABASE_SCHEMA') ?? 'guardiao';

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
  db: { schema },
});

interface AlertaDigest {
  alerta_id: string;
  tipo: string;
  prioridade: string;
  uf: string | null;
  municipio: string | null;
  territorio: string | null;
  distancia_m: string | null;
  criado_em: string;
}

interface Digest {
  inscricao_id: string;
  email: string;
  token_gestao: string;
  destinatario_hash: string;
  qtd_alertas: number;
  alertas: AlertaDigest[];
}

/** Mesma checagem do motor_alertas: só a claim role decide, nunca o byte a byte. */
function ehServiceRole(token: string): boolean {
  try {
    const payloadB64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payloadB64))?.role === 'service_role';
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const inicio = Date.now();
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!ehServiceRole(token)) {
    return json({ status: 'erro', mensagem: 'não autorizado' }, 401);
  }

  let janelaMin = 75; // 60 do cron + 15 de folga; a idempotência absorve a sobreposição
  try {
    const corpo = await req.json();
    if (Number.isInteger(corpo?.janela_min) && corpo.janela_min > 0 && corpo.janela_min <= 10080) {
      janelaMin = corpo.janela_min;
    }
  } catch { /* corpo vazio é o caso normal do cron */ }

  try {
    // Portão 2: o parâmetro do banco manda. Enquanto for false, nada sai —
    // e o painel diz isso ao público lendo a mesma view.
    const { data: par, error: erroPar } = await supabase
      .from('parametro').select('valor').eq('chave', 'envio_email_ativo').single();
    if (erroPar) return json({ status: 'erro', mensagem: erroPar.message }, 500);
    const envioAtivo = par?.valor === 'true';

    const { data: digests, error: erroDig } = await supabase
      .rpc('fn_digest_email_pendente', { p_janela_min: janelaMin });
    if (erroDig) return json({ status: 'erro', mensagem: erroDig.message }, 500);

    const lista = (digests ?? []) as Digest[];
    const totalAlertas = lista.reduce((s, d) => s + d.qtd_alertas, 0);

    // Portão 3: sem chave OU sem ativação → simulação pura. Nada é gravado:
    // a caixa de saída registra envio, e envio não houve.
    if (!envioAtivo || !resendKey) {
      const motivo = !envioAtivo ? 'envio_email_ativo=false' : 'RESEND_API_KEY ausente';
      console.log(`[SIMULACAO] ${motivo}: ${lista.length} destinatário(s), ${totalAlertas} alerta(s), janela ${janelaMin}min`);
      return json({
        status: 'simulacao',
        motivo,
        janela_min: janelaMin,
        destinatarios: lista.length,
        alertas_cobertos: totalAlertas,
        duracao_ms: Date.now() - inicio,
      });
    }

    let enviados = 0, falhas = 0;
    for (const d of lista) {
      const ids = d.alertas.map((a) => a.alerta_id);
      const ok = await enviarDigest(d);
      const { error: erroReg } = await supabase.rpc('registrar_envio_email', {
        p_destinatario_hash: d.destinatario_hash,
        p_alertas: ids,
        p_status: ok ? 'enviado' : 'falha',
        p_detalhe: ok ? null : 'falha no provedor apos retry',
      });
      if (erroReg) console.error('Falha ao registrar envio:', erroReg.message);
      if (ok) enviados++; else falhas++;
    }

    return json({
      status: 'ok',
      janela_min: janelaMin,
      destinatarios: lista.length,
      enviados,
      falhas,
      duracao_ms: Date.now() - inicio,
    });
  } catch (e) {
    console.error('Falha geral:', e);
    return json({ status: 'erro', mensagem: String(e) }, 500);
  }
});

/** Um envio com um retry de backoff curto. O detalhe do erro do provedor NÃO
 *  é repassado ao registro — quem escreve na caixa de saída é a função do
 *  banco, e o gatilho da 0023 redige qualquer endereço que sobrar. */
async function enviarDigest(d: Digest): Promise<boolean> {
  const urlDescadastro = `${basePainel}/descadastrar?token=${d.token_gestao}`;
  const payload = {
    from: remetente,
    to: d.email,
    reply_to: replyTo,
    subject: assuntoDigest(d),
    html: corpoHtml(d, urlDescadastro),
    text: corpoTexto(d, urlDescadastro),
    headers: {
      // RFC 2369: descadastro em um clique também no header, não só no rodapé.
      'List-Unsubscribe': `<${urlDescadastro}>`,
    },
  };

  for (const espera of [0, 2000]) {
    if (espera) await new Promise((r) => setTimeout(r, espera));
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
          // Mesmo digest reapresentado (retry externo) não vira email duplo.
          'Idempotency-Key': `digest/${d.destinatario_hash}/${d.alertas[0]?.alerta_id ?? 'vazio'}/${d.qtd_alertas}`,
        },
        body: JSON.stringify(payload),
      });
      if (resp.ok) return true;
      // 4xx não melhora com retry; só 5xx/timeout justificam a segunda tentativa.
      if (resp.status < 500) {
        console.error(`Resend recusou (${resp.status})`);
        return false;
      }
      console.warn(`Resend ${resp.status}; vai tentar de novo: ${espera === 0}`);
    } catch (e) {
      console.warn('Rede falhou no envio; retry:', espera === 0, String(e).slice(0, 120));
    }
  }
  return false;
}

function assuntoDigest(d: Digest): string {
  const criticos = d.alertas.filter((a) => a.prioridade === 'CRITICA').length;
  if (criticos > 0) {
    return `[CRÍTICO] ${d.qtd_alertas} alerta(s) de fogo na sua área de interesse — ${criticos} dentro de terra indígena`;
  }
  return `${d.qtd_alertas} alerta(s) de fogo na sua área de interesse`;
}

function linhaAlerta(a: AlertaDigest): string {
  const onde = [a.territorio ? `TI ${a.territorio}` : null,
                a.municipio ? `${a.municipio}/${a.uf ?? ''}` : a.uf]
    .filter(Boolean).join(' · ');
  const dist = a.distancia_m != null && a.distancia_m !== ''
    ? (Number(a.distancia_m) === 0 ? 'dentro do limite' : `a ${Number(a.distancia_m).toLocaleString('pt-BR')} m`)
    : null;
  const quando = new Date(a.criado_em).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  return [`[${a.prioridade}] ${a.tipo}`, onde, dist, quando].filter(Boolean).join(' — ');
}

function corpoTexto(d: Digest, urlDescadastro: string): string {
  const linhas = d.alertas.map((a) => `  • ${linhaAlerta(a)}`).join('\n');
  return `GeoCurupira — alertas de fogo na sua área de interesse

${linhas}

Veja no painel: ${basePainel}
Foco de calor indica detecção por satélite; não prova autoria nem origem.

Você recebe porque confirmou a inscrição. Descadastro em um clique:
${urlDescadastro}
Contato do responsável: ${replyTo}
`;
}

function corpoHtml(d: Digest, urlDescadastro: string): string {
  const itens = d.alertas.map((a) => `<li>${escapeHtml(linhaAlerta(a))}</li>`).join('');
  return `<p><strong>GeoCurupira</strong> — alertas de fogo na sua área de interesse.</p>
<ul>${itens}</ul>
<p><a href="${basePainel}">Abrir o painel</a></p>
<p style="color:#666;font-size:13px">Foco de calor indica detecção por satélite; não prova autoria nem origem.</p>
<p style="color:#666;font-size:13px">Você recebe porque confirmou a inscrição.
<a href="${urlDescadastro}">Descadastrar em um clique</a> ·
Contato do responsável: ${replyTo}</p>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
