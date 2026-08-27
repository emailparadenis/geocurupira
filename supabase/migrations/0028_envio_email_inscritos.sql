-- Sprint 05, Bloco 1: o plano de ENVIO por email para inscritos do cadastro
-- público. Tudo aditivo: nenhum objeto existente é alterado (ADR-006).
--
-- Peças: hash canônico do plano de envio, lista de supressão (bounce e
-- reclamação), índice único de idempotência em notificacao (aceite 1.3),
-- destinatários por alerta (espelho da versão push, 0024), digest por
-- destinatário em janela (aceite 1.4) e registro idempotente de envio.

set search_path = guardiao, extensions, public;

-- ---------------------------------------------------------------------------
-- 1. Hash canônico do plano de envio.
--
-- sha256(lower(trim(email))), sem sal — deliberado e diferente do email_hash
-- salgado do plano de CADASTRO (0016): o webhook de bounce recebe o endereço
-- em claro do provedor e precisa recomputar o MESMO hash sem depender do sal
-- (que o item 11 do backlog vai mover para o Vault). As três tabelas que usam
-- este hash (notificacao, supressao_email) são invisíveis à anon por RLS e
-- grant, então a superfície de ataque de dicionário é a mesma do banco em si.
create or replace function guardiao.fn_email_hash(p_email text)
returns text
language sql immutable strict
set search_path = guardiao, extensions, pg_temp
as $$
  select encode(digest(lower(trim(p_email)), 'sha256'), 'hex')
$$;

revoke all on function guardiao.fn_email_hash(text) from public, anon, authenticated;

comment on function guardiao.fn_email_hash(text) is
  'Hash canônico do plano de envio: sha256(lower(trim(email))) em hex. '
  'Recomputável pelo webhook de bounce sem acesso ao sal do cadastro.';

-- ---------------------------------------------------------------------------
-- 2. Lista de supressão. Guarda SÓ o hash — o endereço em claro que chega do
-- webhook morre na Edge Function. Endereço suprimido não recebe mais nada.
create table guardiao.supressao_email (
  destinatario_hash text primary key
    constraint supressao_email_hash_formato check (destinatario_hash ~ '^[0-9a-f]{64}$'),
  motivo   text not null
    constraint supressao_email_motivo check (motivo in ('bounce', 'reclamacao', 'manual')),
  origem   text
    constraint supressao_email_origem_tamanho check (origem is null or length(origem) <= 120),
  criado_em timestamptz not null default now()
);

alter table guardiao.supressao_email enable row level security;
revoke all on table guardiao.supressao_email from public, anon, authenticated;

comment on table guardiao.supressao_email is
  'Endereços que não podem mais receber email (bounce/reclamação/manual), '
  'identificados apenas por fn_email_hash. Escrita: só service_role, via '
  'webhook do provedor ou operação manual. Sem PII em claro.';

-- ---------------------------------------------------------------------------
-- 3. Idempotência do envio (aceite 1.3): a chave alerta+canal+destinatário
-- vira restrição de banco, não disciplina de código. Parcial porque o
-- descadastro (0018) reescreve o hash para 'removido:<id>' — essas linhas
-- ficam fora da unicidade de propósito.
create unique index uq_notificacao_alerta_canal_dest
  on guardiao.notificacao (alerta_id, canal, destinatario_hash)
  where destinatario_hash ~ '^[0-9a-f]{64}$';

comment on index guardiao.uq_notificacao_alerta_canal_dest is
  'Reexecução do envio não duplica notificação: a chave lógica '
  '(alerta, canal, destinatário) é única enquanto o hash for real (não removido:).';

-- ---------------------------------------------------------------------------
-- 4. Destinatários de email de um alerta — espelho de
-- destinatarios_push_do_alerta (0024), com as duas exclusões do email:
-- quem já recebeu (idempotência) e quem está suprimido.
create or replace function guardiao.destinatarios_email_do_alerta(p_alerta uuid)
returns table (inscricao_id uuid, email text, token_gestao uuid, destinatario_hash text)
language sql stable
security definer
set search_path = guardiao, extensions, pg_catalog, pg_temp
as $$
  select i.id, i.email, i.token_gestao, guardiao.fn_email_hash(i.email)
    from guardiao.alerta_gerado a
    join guardiao.inscricao_alerta i
      on i.status = 'confirmado'
     and i.email is not null
     and (
       (i.uf is not null and i.uf = a.uf)
       or (a.municipio_ibge = any (i.municipios_ibge))
     )
   where a.id = p_alerta
     and not exists (
       select 1 from guardiao.notificacao n
        where n.alerta_id = a.id
          and n.canal = 'email'
          and n.destinatario_hash = guardiao.fn_email_hash(i.email)
          and n.status = 'enviado'
     )
     and not exists (
       select 1 from guardiao.supressao_email s
        where s.destinatario_hash = guardiao.fn_email_hash(i.email)
     );
$$;

revoke all on function guardiao.destinatarios_email_do_alerta(uuid) from public, anon, authenticated;

comment on function guardiao.destinatarios_email_do_alerta(uuid) is
  'Inscrições confirmadas cuja abrangência (UF inteira ou municípios) cobre o '
  'alerta, excluindo quem já recebeu e quem está na supressão.';

-- ---------------------------------------------------------------------------
-- 5. Digest por destinatário (aceite 1.4): em pico de queimada, um email por
-- alerta destrói a reputação do domínio e afoga quem recebe. Uma chamada
-- devolve, por inscrito, TODOS os alertas da janela que lhe dizem respeito,
-- ordenados por prioridade e distância — o valor está na priorização.
-- O payload é minimizado (aceite 1.7): identificador, contexto agregado e
-- nada de coordenada exata nem PII de terceiro.
create or replace function guardiao.fn_digest_email_pendente(p_janela_min int default 60)
returns table (
  inscricao_id uuid,
  email text,
  token_gestao uuid,
  destinatario_hash text,
  qtd_alertas int,
  alertas jsonb
)
language sql stable
security definer
set search_path = guardiao, extensions, pg_catalog, pg_temp
as $$
  select i.id,
         i.email,
         i.token_gestao,
         guardiao.fn_email_hash(i.email),
         count(*)::int,
         jsonb_agg(
           jsonb_build_object(
             'alerta_id',    a.id,
             'tipo',         a.tipo,
             'prioridade',   a.prioridade,
             'uf',           a.uf,
             'municipio',    m.nome,
             'territorio',   a.gatilho->>'ti_nome',
             'distancia_m',  a.gatilho->>'distancia_m',
             'criado_em',    a.criado_em
           )
           order by array_position(array['CRITICA','ALTA','MEDIA','BAIXA'], a.prioridade),
                    nullif(a.gatilho->>'distancia_m','')::numeric nulls last,
                    a.criado_em desc
         )
    from guardiao.alerta_gerado a
    left join guardiao.municipio_ibge m on m.codigo_ibge = a.municipio_ibge
    join guardiao.inscricao_alerta i
      on i.status = 'confirmado'
     and i.email is not null
     and (
       (i.uf is not null and i.uf = a.uf)
       or (a.municipio_ibge = any (i.municipios_ibge))
     )
   where a.criado_em > now() - make_interval(mins => p_janela_min)
     and not exists (
       select 1 from guardiao.notificacao n
        where n.alerta_id = a.id
          and n.canal = 'email'
          and n.destinatario_hash = guardiao.fn_email_hash(i.email)
          and n.status = 'enviado'
     )
     and not exists (
       select 1 from guardiao.supressao_email s
        where s.destinatario_hash = guardiao.fn_email_hash(i.email)
     )
   group by i.id, i.email, i.token_gestao
$$;

revoke all on function guardiao.fn_digest_email_pendente(int) from public, anon, authenticated;

comment on function guardiao.fn_digest_email_pendente(int) is
  'Um registro por inscrito com os alertas da janela que sua abrangência cobre, '
  'já filtrados por idempotência e supressão, ordenados por prioridade e '
  'distância. É a fonte única do sender (Edge Function enviar_digest).';

-- ---------------------------------------------------------------------------
-- 6. Registro idempotente de envio (aceite 1.3 e V5): retry não duplica e
-- nunca rebaixa um 'enviado'. O detalhe de erro passa pelo gatilho da 0023,
-- que redige qualquer endereço que o provedor devolva.
create or replace function guardiao.registrar_envio_email(
  p_destinatario_hash text,
  p_alertas uuid[],
  p_status text,
  p_detalhe text default null
)
returns int
language plpgsql volatile
security definer
set search_path = guardiao, extensions, pg_catalog, pg_temp
as $$
declare
  afetadas int;
begin
  if p_status not in ('pendente', 'enviado', 'falha') then
    raise exception 'status inválido: %', p_status;
  end if;

  insert into guardiao.notificacao
         (alerta_id, canal, destinatario_hash, status, detalhe_erro, enviado_em)
  select a_id, 'email', p_destinatario_hash, p_status, p_detalhe,
         case when p_status = 'enviado' then now() end
    from unnest(p_alertas) as a_id
  on conflict (alerta_id, canal, destinatario_hash)
     where destinatario_hash ~ '^[0-9a-f]{64}$'
  do update
     set status       = excluded.status,
         detalhe_erro = excluded.detalhe_erro,
         enviado_em   = excluded.enviado_em
   where notificacao.status is distinct from 'enviado';

  get diagnostics afetadas = row_count;
  return afetadas;
end;
$$;

revoke all on function guardiao.registrar_envio_email(text, uuid[], text, text) from public, anon, authenticated;

comment on function guardiao.registrar_envio_email(text, uuid[], text, text) is
  'Grava o resultado de um envio de digest: uma linha por alerta coberto. '
  'Conflito na chave única atualiza em vez de duplicar; um enviado nunca '
  'regride para falha.';
