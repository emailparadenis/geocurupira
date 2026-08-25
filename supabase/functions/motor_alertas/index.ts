// Edge Function: motor_alertas
//
// Chama executar_todas_regras() no banco, coleta os alertas críticos gerados
// na última hora e dispara notificações para as comunidades cadastradas.
//
// Invocação: agendada via pg_cron a cada hora, ou manual via:
//   supabase functions invoke motor_alertas

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const resendKey = Deno.env.get('RESEND_API_KEY');
const emailRemetente = Deno.env.get('EMAIL_REMETENTE') ?? 'alertas@guardiao-floresta.org.br';

// O projeto vive no schema dedicado `guardiao` (banco compartilhado).
// db.schema faz .from() e .rpc() usarem os headers *-Profile do PostgREST.
const schema = Deno.env.get('SUPABASE_SCHEMA') ?? 'guardiao';

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
  db: { schema },
});

interface ExecucaoResultado {
  foco_em_uc_integral: number;
  foco_proximo_ti: number;
  reincidencia_h3: number;
  desmat_em_ti: number;
  total: number;
  duracao_ms: number;
}

interface AlertaCritico {
  id: string;
  tipo: string;
  prioridade: string;
  gatilho: Record<string, unknown>;
  geom: { type: string; coordinates: [number, number] } | null;
  municipio_ibge: string | null;
  uf: string | null;
  criado_em: string;
}

interface Comunidade {
  id: string;
  nome: string;
  email_contato: string | null;
  raio_alerta_km: number;
}

/**
 * O verify_jwt=true da plataforma ja validou a ASSINATURA do JWT antes de
 * chegarmos aqui; resta diferenciar anon de service_role pela claim `role`.
 * (Comparar o bearer byte a byte com a env SUPABASE_SERVICE_ROLE_KEY nao
 * funciona: o runtime pode injetar um JWT de geracao diferente do que o
 * dashboard exibe, valido porem nao identico.)
 */
function ehServiceRole(token: string): boolean {
  try {
    const payloadB64 = token.split('.')[1]
      .replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(payloadB64));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const inicio = Date.now();

  // verify_jwt = true não basta: a anon key é um JWT válido e é pública por
  // definição, então sem esta checagem qualquer visitante do painel poderia
  // disparar o motor e a rajada de emails. Só um JWT com role=service_role
  // passa — que é o que o pg_cron envia (ver docs/DEPLOYMENT.md §8).
  const token = (req.headers.get('Authorization') ?? '')
    .replace(/^Bearer\s+/i, '')
    .trim();

  if (!ehServiceRole(token)) {
    console.warn('Invocação não autorizada rejeitada');
    return json({ status: 'erro', mensagem: 'não autorizado' }, 401);
  }

  try {
    // 1. Executa todas as regras no banco
    const { data: resultado, error: erroRegras } = await supabase.rpc(
      'executar_todas_regras'
    );

    if (erroRegras) {
      console.error('Erro ao executar regras:', erroRegras);
      return json({ status: 'erro', mensagem: erroRegras.message }, 500);
    }

    const r = resultado as ExecucaoResultado;
    console.log('Regras executadas:', r);

    // 2. Coleta alertas críticos ainda não notificados
    const { data: alertas, error: erroAlertas } = await supabase
      .from('alerta_gerado')
      .select('id, tipo, prioridade, gatilho, geom, municipio_ibge, uf, criado_em')
      .in('prioridade', ['ALTA', 'CRITICA'])
      .gte('criado_em', new Date(Date.now() - 60 * 60 * 1000).toISOString())
      .order('criado_em', { ascending: false })
      .limit(200);

    if (erroAlertas) {
      console.error('Erro ao coletar alertas:', erroAlertas);
    }

    // 3. Para cada alerta, encontra comunidades dentro do raio e notifica
    let notificacoesEnviadas = 0;
    let notificacoesFalhadas = 0;

    for (const alerta of (alertas ?? []) as AlertaCritico[]) {
      if (!alerta.geom) continue;

      const [lng, lat] = alerta.geom.coordinates;

      // busca comunidades próximas via RPC (usa índice GiST no banco)
      const { data: comunidades, error: erroCom } = await supabase.rpc(
        'comunidades_proximas',
        { lat_alvo: lat, lng_alvo: lng }
      );

      if (erroCom) {
        console.warn('Erro buscando comunidades:', erroCom);
        continue;
      }

      for (const c of (comunidades ?? []) as Comunidade[]) {
        if (!c.email_contato) continue;

        // Invocação repetida na mesma hora (cron + teste manual) não pode
        // reenviar o mesmo alerta à mesma comunidade. O índice único parcial
        // uq_notif_alerta_comunidade garante isso no banco; aqui evitamos
        // até o envio do email.
        const { data: jaNotificada } = await supabase
          .from('notificacao')
          .select('id')
          .eq('alerta_id', alerta.id)
          .eq('comunidade_id', c.id)
          .eq('status', 'enviado')
          .limit(1);

        if (jaNotificada && jaNotificada.length > 0) continue;

        const ok = await enviarEmail(c, alerta);
        await registrarNotificacao(alerta.id, c.id, c.email_contato, ok);

        if (ok) notificacoesEnviadas++;
        else notificacoesFalhadas++;
      }
    }

    return json({
      status: 'ok',
      regras: r,
      notificacoes_enviadas: notificacoesEnviadas,
      notificacoes_falhadas: notificacoesFalhadas,
      duracao_total_ms: Date.now() - inicio,
    });
  } catch (e) {
    console.error('Falha geral:', e);
    return json({ status: 'erro', mensagem: String(e) }, 500);
  }
});

async function enviarEmail(c: Comunidade, alerta: AlertaCritico): Promise<boolean> {
  if (!resendKey) {
    console.log(`[SIMULACAO] Alerta ${alerta.tipo} para ${c.email_contato}`);
    return true;
  }

  const assunto = `[${alerta.prioridade}] ${alerta.tipo} próximo à ${c.nome}`;
  const corpo = montarCorpoEmail(c, alerta);

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailRemetente,
        to: c.email_contato,
        subject: assunto,
        html: corpo,
      }),
    });

    return resp.ok;
  } catch (e) {
    console.error('Falha ao enviar email:', e);
    return false;
  }
}

function montarCorpoEmail(c: Comunidade, alerta: AlertaCritico): string {
  const g = alerta.gatilho as Record<string, unknown>;
  const linhas = Object.entries(g)
    .map(([k, v]) => `<li><strong>${k}</strong>: ${String(v)}</li>`)
    .join('');

  return `
<p>Olá,</p>
<p>Um alerta de prioridade <strong>${alerta.prioridade}</strong> foi gerado próximo à comunidade cadastrada <strong>${c.nome}</strong>.</p>
<h3>Tipo: ${alerta.tipo}</h3>
<ul>${linhas}</ul>
<p>Município: ${alerta.municipio_ibge ?? 'não identificado'} / ${alerta.uf ?? '-'}</p>
<p>Gerado em: ${alerta.criado_em}</p>
<p>Esta é uma mensagem automática do Guardião da Floresta. Para descadastro, responda este email.</p>
`;
}

async function registrarNotificacao(
  alertaId: string,
  comunidadeId: string,
  destinatario: string,
  sucesso: boolean
): Promise<void> {
  const hash = await hashString(destinatario);

  await supabase.from('notificacao').insert({
    alerta_id: alertaId,
    comunidade_id: comunidadeId,
    canal: 'email',
    destinatario_hash: hash,
    status: sucesso ? 'enviado' : 'falha',
    enviado_em: sucesso ? new Date().toISOString() : null,
  });
}

async function hashString(s: string): Promise<string> {
  const buf = new TextEncoder().encode(s);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
