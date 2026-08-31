-- Sprint Retrospectiva/Procedência, Bloco A.
--
-- Separa TRÊS tempos que até aqui estavam colapsados em `criado_em`:
--   criado_em   — quando a linha foi escrita no banco;
--   ocorrido_em — quando o evento aconteceu no mundo (data_hora do foco);
--   ingest_at   — quando o dado entrou na base (já existe em foco_calor).
-- Sem `ocorrido_em`, um backfill retroativo colapsaria a série inteira num
-- único dia do gráfico. Toda série temporal do painel passa a ser plotada
-- em `ocorrido_em`.
--
-- Também blinda o caminho de notificação ANTES de existir qualquer linha
-- retroativa: `fn_digest_email_pendente` filtra por `criado_em`, então as
-- ~14 mil linhas do backfill (criado_em = now()) cairiam todas no digest.
-- Linha de base medida antes desta migração: fn_digest_email_pendente(60) = 0.

set search_path = guardiao, extensions, public;

-- ---------------------------------------------------------------------------
-- 1. Colunas de origem e procedência.
alter table guardiao.alerta_gerado
  add column if not exists origem       text not null default 'TEMPO_REAL',
  add column if not exists ocorrido_em  timestamptz,
  add column if not exists motor_versao text,
  add column if not exists regra_params jsonb;

alter table guardiao.alerta_gerado
  drop constraint if exists ck_alerta_origem;
alter table guardiao.alerta_gerado
  add constraint ck_alerta_origem check (origem in ('TEMPO_REAL', 'RETROSPECTIVA'));

comment on column guardiao.alerta_gerado.origem is
  'TEMPO_REAL: emitido pelo motor em produção. RETROSPECTIVA: reconstruído '
  'pela reexecução da mesma regra sobre o acervo já ingerido. Só TEMPO_REAL '
  'alimenta o caminho de notificação.';
comment on column guardiao.alerta_gerado.ocorrido_em is
  'Quando o evento ocorreu no mundo (foco_calor.data_hora), não quando a linha '
  'foi escrita. É este o eixo temporal de toda série do painel.';
comment on column guardiao.alerta_gerado.motor_versao is
  'Identificador imutável da versão da regra que gerou a linha '
  '(ex.: regra_foco_proximo_ti@v2). Sem ele, regra recalibrada torna alertas '
  'antigos incomparáveis em silêncio.';
comment on column guardiao.alerta_gerado.regra_params is
  'Limiares efetivos da execução (raio, janela). A diferença entre "o alerta '
  'disparou" e "o alerta disparou sob estes limiares".';

-- ---------------------------------------------------------------------------
-- 2. O arquivo espelha a origem, coluna a coluna.
-- alerta_gerado_arquivo = alerta_gerado + arquivado_em + motivo_arquivo.
-- Adicionar coluna só na origem criaria deriva silenciosa entre as duas.
alter table guardiao.alerta_gerado_arquivo
  add column if not exists origem       text not null default 'TEMPO_REAL',
  add column if not exists ocorrido_em  timestamptz,
  add column if not exists motor_versao text,
  add column if not exists regra_params jsonb;

-- ---------------------------------------------------------------------------
-- 3. Backfill de ocorrido_em nas 510 linhas existentes.
-- 358 FOCO_PROXIMO_TI têm foco_id; 152 REINCIDENCIA_H3 não têm, mas carregam
-- 'ultimo_foco' no gatilho (verificado). Nenhuma linha cai em criado_em.
update guardiao.alerta_gerado a
   set ocorrido_em = f.data_hora
  from guardiao.foco_calor f
 where a.foco_id = f.id
   and a.ocorrido_em is null;

update guardiao.alerta_gerado
   set ocorrido_em = coalesce(
         ocorrido_em,
         (gatilho->>'ultimo_foco')::timestamptz,
         (gatilho->>'data_hora_foco')::timestamptz,
         criado_em)
 where ocorrido_em is null;

alter table guardiao.alerta_gerado alter column ocorrido_em set not null;

-- ---------------------------------------------------------------------------
-- 4. Índices da série temporal e do recorte por origem.
create index if not exists ix_alerta_ocorrido_em on guardiao.alerta_gerado (ocorrido_em desc);
create index if not exists ix_alerta_origem_tipo on guardiao.alerta_gerado (origem, tipo);

-- ---------------------------------------------------------------------------
-- 5. BLINDAGEM DO CAMINHO DE NOTIFICAÇÃO (obrigatório antes do backfill).
-- As três funções abaixo são recriadas idênticas ao que já eram, com uma única
-- adição: `and a.origem = 'TEMPO_REAL'`. Alerta reconstruído nunca vira email
-- nem push — ninguém pode ser notificado hoje sobre um incêndio de 2025.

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
     -- Alerta reconstruído não notifica ninguém.
     and a.origem = 'TEMPO_REAL'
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
     and a.origem = 'TEMPO_REAL'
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

create or replace function guardiao.destinatarios_push_do_alerta(p_alerta uuid)
returns table (id uuid, endpoint text, p256dh text, auth text)
language sql stable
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
     and a.origem = 'TEMPO_REAL'
     and not exists (
       select 1 from guardiao.notificacao n
        where n.alerta_id = a.id
          and n.canal = 'push'
          and n.destinatario_hash = encode(digest(s.endpoint, 'sha256'), 'hex')
          and n.status = 'enviado'
     );
$$;

-- Grants reafirmados: lição da 0029 — no schema guardiao nada é herdado, e
-- CREATE OR REPLACE não é lugar para descobrir isso por 403 em produção.
grant execute on function guardiao.fn_digest_email_pendente(int) to service_role;
grant execute on function guardiao.destinatarios_email_do_alerta(uuid) to service_role;
grant execute on function guardiao.destinatarios_push_do_alerta(uuid) to service_role;