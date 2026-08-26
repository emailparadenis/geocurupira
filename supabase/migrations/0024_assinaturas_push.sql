-- Item 14 do backlog: assinaturas de Web Push e seleção de destinatários.
--
-- Desenho espelhado no cadastro por email (0016/0018), porque o problema é o
-- mesmo: escrita vinda da anon key, num banco compartilhado, sem autenticação.
--
-- O que NÃO existe aqui, de propósito: o envio HTTP. Ele depende do
-- VAPID_SUBJECT, que ainda não foi definido, e de uma assinatura real de
-- navegador para ser verificado de ponta a ponta. Enquanto isso, a flag
-- `envio_push_ativo` fica false e a interface já declara que nada sai.

-- (1) 'push' passa a ser canal válido na caixa de saída existente.
alter table guardiao.notificacao drop constraint if exists notificacao_canal_check;
alter table guardiao.notificacao
  add constraint notificacao_canal_check
  check (canal = any (array['email','webhook','sms','push']));

-- (2) Assinaturas.
--
-- O `endpoint` é a URL do serviço de push e NÃO pode ser hasheada: é para onde
-- o POST vai. Por isso ela é o dado mais sensível da tabela — é um identificador
-- de aparelho — e a anon nunca pode LER esta tabela, só inserir.
create table if not exists guardiao.inscricao_push (
  id                    uuid primary key default gen_random_uuid(),
  endpoint              text        not null,
  p256dh                text        not null,
  auth                  text        not null,
  uf                    char(2),
  municipios_ibge       text[]      not null default '{}',
  status                text        not null default 'ativa',
  consentimento_lgpd    boolean     not null,
  consentimento_versao  text        not null,
  consentimento_em      timestamptz not null default now(),
  ip_hash               text,
  honeypot              text,
  falhas_seguidas       int         not null default 0,
  ultima_falha_em       timestamptz,
  removida_em           timestamptz,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  constraint inscricao_push_status_check
    check (status = any (array['ativa','removida'])),
  -- Mesma regra de abrangência do cadastro por email: ou UF inteira, ou de 1 a
  -- 10 municípios. Nunca as duas, nunca nenhuma. Sem coluna de geometria.
  constraint inscricao_push_abrangencia_check check (
    (uf is not null and cardinality(municipios_ibge) = 0)
    or (uf is null and cardinality(municipios_ibge) between 1 and 10)
  ),
  -- Só endpoints de serviço de push conhecido, sobre TLS. Barra a inserção de
  -- URL arbitrária, que transformaria a tabela em trampolim de requisição.
  constraint inscricao_push_endpoint_check check (
    endpoint ~ '^https://fcm\.googleapis\.com/'
    or endpoint ~ '^https://updates\.push\.services\.mozilla\.com/'
    or endpoint ~ '^https://[A-Za-z0-9.-]+\.push\.apple\.com/'
    or endpoint ~ '^https://[A-Za-z0-9.-]+\.notify\.windows\.com/'
    or endpoint ~ '^https://[A-Za-z0-9.-]+\.googleapis\.com/'
  ),
  constraint inscricao_push_tamanhos_check check (
    length(endpoint) between 30 and 1000
    and length(p256dh) between 60 and 200
    and length(auth) between 16 and 100
  )
);

create unique index if not exists uq_inscricao_push_endpoint
  on guardiao.inscricao_push (endpoint);
create index if not exists ix_inscricao_push_uf
  on guardiao.inscricao_push (uf) where status = 'ativa';
create index if not exists ix_inscricao_push_municipios
  on guardiao.inscricao_push using gin (municipios_ibge) where status = 'ativa';

comment on table guardiao.inscricao_push is
  'Assinaturas de Web Push. O endpoint identifica um APARELHO: anon insere e '
  'nunca lê. Sem coluna de geometria — a menor área é o município.';

-- (3) Gatilho: todo campo de controle é reescrito no servidor, e reinscrição
-- do mesmo aparelho ATUALIZA a abrangência em vez de duplicar ou dar erro.
create or replace function guardiao.trg_inscricao_push_antes()
returns trigger
language plpgsql
security definer
set search_path = guardiao, pg_catalog, pg_temp
as $$
declare
  v_ip_hash text;
  v_n       int;
begin
  -- Campo-isca: descarta em silêncio (o robô recebe sucesso).
  if coalesce(new.honeypot, '') <> '' then
    return null;
  end if;
  new.honeypot := null;

  v_ip_hash := guardiao.hash_ip_requisicao();
  new.ip_hash := v_ip_hash;

  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip_hash, 'push');

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'push' and criado_em > now() - interval '1 hour';
  if v_n > 10 then
    raise exception 'Muitas assinaturas a partir desta conexao. Tente mais tarde.'
      using errcode = '53400';
  end if;

  -- Servidor manda nestes campos, sempre.
  new.status := 'ativa';
  new.removida_em := null;
  new.falhas_seguidas := 0;
  new.ultima_falha_em := null;
  new.criado_em := now();
  new.atualizado_em := now();
  new.consentimento_em := now();

  if new.uf is not null then
    new.uf := upper(new.uf);
    if not exists (select 1 from guardiao.municipio_ibge where uf = new.uf) then
      raise exception 'UF inexistente na malha do IBGE.' using errcode = '22023';
    end if;
    new.municipios_ibge := '{}';
  end if;

  -- Mesmo aparelho assinando de novo: atualiza a abrangência e não duplica.
  update guardiao.inscricao_push
     set uf = new.uf,
         municipios_ibge = new.municipios_ibge,
         status = 'ativa',
         removida_em = null,
         falhas_seguidas = 0,
         atualizado_em = now()
   where endpoint = new.endpoint;
  if found then
    return null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_inscricao_push_antes on guardiao.inscricao_push;
create trigger trg_inscricao_push_antes
  before insert on guardiao.inscricao_push
  for each row execute function guardiao.trg_inscricao_push_antes();

-- (4) RLS: anon insere sob condição, e NUNCA lê.
alter table guardiao.inscricao_push enable row level security;
alter table guardiao.inscricao_push force row level security;

drop policy if exists "anon assina push com consentimento" on guardiao.inscricao_push;
create policy "anon assina push com consentimento"
  on guardiao.inscricao_push for insert to anon, authenticated
  with check (
    consentimento_lgpd is true
    and consentimento_versao = 'v2-2026-08'
    and (
      (uf is not null and cardinality(municipios_ibge) = 0)
      or (uf is null and cardinality(municipios_ibge) between 1 and 10)
    )
  );

revoke all on guardiao.inscricao_push from anon, authenticated;
grant insert (endpoint, p256dh, auth, uf, municipios_ibge,
              consentimento_lgpd, consentimento_versao, honeypot)
  on guardiao.inscricao_push to anon, authenticated;

-- (5) Estado do envio, no mesmo lugar que o email. A coluna nova entra no FIM
-- porque CREATE OR REPLACE VIEW só permite acrescentar ao final — e derrubar a
-- view quebraria a consulta que o painel já faz por PostgREST.
insert into guardiao.parametro (chave, valor, descricao)
values ('envio_push_ativo', 'false',
        'Liga o disparo de Web Push. Exige VAPID_SUBJECT definido e chaves no Vault.')
on conflict (chave) do nothing;

create or replace view guardiao.vw_estado_envio as
select
  (select valor = 'true' from guardiao.parametro where chave = 'envio_email_ativo') as envio_email_ativo,
  case when (select valor = 'true' from guardiao.parametro where chave = 'envio_email_ativo')
       then 72 else 2160 end as horas_ate_expirar,
  (select valor = 'true' from guardiao.parametro where chave = 'envio_push_ativo')  as envio_push_ativo;

grant select on guardiao.vw_estado_envio to anon, authenticated;

-- (6) Seleção de destinatários de um alerta. É a peça do disparador que dá
-- para verificar hoje: puro SQL, sem depender de chave nem de rede.
create or replace function guardiao.destinatarios_push_do_alerta(p_alerta uuid)
returns table (id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = guardiao, extensions, pg_catalog, pg_temp
as $$
  select s.id, s.endpoint, s.p256dh, s.auth
    from guardiao.alerta_gerado a
    join guardiao.inscricao_push s
      on s.status = 'ativa'
     and (
       (s.uf is not null and s.uf = a.uf)
       or (a.municipio_ibge = any (s.municipios_ibge))
     )
   where a.id = p_alerta
     -- Nunca notificar o mesmo aparelho duas vezes sobre o mesmo alerta.
     and not exists (
       select 1 from guardiao.notificacao n
        where n.alerta_id = a.id
          and n.canal = 'push'
          and n.destinatario_hash = encode(digest(s.endpoint, 'sha256'), 'hex')
          and n.status = 'enviado'
     );
$$;

revoke all on function guardiao.destinatarios_push_do_alerta(uuid) from public, anon, authenticated;

comment on function guardiao.destinatarios_push_do_alerta(uuid) is
  'Assinaturas ativas cuja abrangência cobre o alerta, excluindo as que já '
  'receberam. O destinatario_hash na notificacao é sha256 do endpoint — o '
  'endereço do aparelho nunca entra na caixa de saída em claro.';
