-- 0021 — Correcoes dos pareceres F (jurado) e G (linguagem)
--
-- F-1 / G-1.7 — O DEFEITO MAIS GRAVE DO PROJETO ATE AQUI.
--   A tela de sucesso do cadastro afirma "Enviamos um email para voce" e
--   "sem isso ele e apagado em 72 horas". Nenhum codigo envia esse email:
--   `motor_alertas` le `comunidade`, nunca `inscricao_alerta`, e nao existe
--   remetente configurado. Mas o expurgo das 03:17 APAGA MESMO. Ou seja: o
--   formulario prometia uma mensagem que nao existe e destruia o cadastro
--   72 horas depois. Um triturador educado.
--
--   O projeto escreveu, no proprio TEXTO_LGPD_CADASTRO.md, o invariante
--   "proibido qualquer texto que afirme ou sugira que alertas ja estao sendo
--   enviados" — e violou o mesmo principio uma camada acima. Corrigido aqui
--   na raiz: enquanto nao houver remetente, a inscricao vive 90 dias, e o
--   texto passa a dizer a verdade.
--
-- G-1.8 — Mudou o texto de consentimento, sobe a versao E a policy junto.
--   Consentimento gravado sob rotulo de um texto que ninguem leu e
--   exatamente o defeito que o versionamento existe para impedir.
--
-- F-2 (numeros) — "664 terras indigenas monitoradas" e falso: a regra de
--   proximidade so alcanca as fases Regularizada e Homologada, isto e, 511.
--   153 poligonos (23%) apareciam como monitorados sem nenhuma regra
--   olhando para eles. View nova para o painel rotular certo.

-- ---------------------------------------------------------------------------
-- 1. Parametro de operacao: o envio de email esta ligado?
-- ---------------------------------------------------------------------------

create table if not exists guardiao.parametro (
  chave         text primary key,
  valor         text not null,
  descricao     text,
  atualizado_em timestamptz not null default now()
);

comment on table guardiao.parametro is
  'Parametros de operacao que mudam o COMPORTAMENTO do sistema e o TEXTO exibido ao usuario. Existe para que o painel nunca afirme algo que a infraestrutura nao faz.';

insert into guardiao.parametro (chave, valor, descricao) values
  ('envio_email_ativo', 'false',
   'Ha remetente de email configurado (RESEND_API_KEY no Vault + job de notificacao)? Enquanto for false: nenhuma mensagem sai do sistema, a inscricao pendente vive 90 dias em vez de 72 horas, e o painel precisa dizer que nada foi enviado.')
on conflict (chave) do nothing;

alter table guardiao.parametro enable row level security;
alter table guardiao.parametro force row level security;
revoke all on guardiao.parametro from anon, authenticated;

-- O painel PRECISA ler este parametro para escolher o texto certo. E um
-- booleano de operacao, nao dado de pessoa: leitura publica por view.
create or replace view guardiao.vw_estado_envio as
select (select valor = 'true' from guardiao.parametro where chave = 'envio_email_ativo')
         as envio_email_ativo,
       case when (select valor = 'true' from guardiao.parametro where chave = 'envio_email_ativo')
            then 72 else 2160 end as horas_ate_expirar;

comment on view guardiao.vw_estado_envio is
  'O painel le isto para saber se pode dizer que enviou email. Enquanto envio_email_ativo for false, a tela de sucesso NAO pode afirmar que uma mensagem foi enviada.';

grant select on guardiao.vw_estado_envio to anon, authenticated;

create or replace function guardiao.envio_email_ativo()
returns boolean
language sql
stable
security definer
set search_path = guardiao, pg_temp
as $fn$
  select coalesce((select valor = 'true' from guardiao.parametro
                    where chave = 'envio_email_ativo'), false)
$fn$;

revoke execute on function guardiao.envio_email_ativo() from public;
grant execute on function guardiao.envio_email_ativo() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Retencao passa a acompanhar a realidade (F-1)
-- ---------------------------------------------------------------------------

create or replace function guardiao.fn_guarda_inscricao()
returns trigger
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_ip_hash  text;
  v_n        int;
  v_desafio  guardiao.desafio_pow%rowtype;
  v_hash     text;
  v_validos  int;
  v_dominio  text;
begin
  -- (a) IP confiavel e REGISTRO DA TENTATIVA, antes de qualquer bifurcacao.
  v_ip_hash := guardiao.fn_ip_hash();
  new.ip_hash := v_ip_hash;
  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip_hash, 'cadastro');

  -- (b) Rate-limit em tres faixas, contado sobre TENTATIVAS, nao sobre linhas.
  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 3 then
    raise exception 'Muitas tentativas a partir desta conexao. Tente novamente em uma hora.'
      using errcode = 'PT429';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 day';
  if v_n > 20 then
    raise exception 'Limite diario de cadastros desta conexao atingido.'
      using errcode = 'PT429';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 200 then
    raise exception 'Cadastro temporariamente indisponivel por excesso de solicitacoes.'
      using errcode = 'PT429';
  end if;

  -- (c) Campo-isca. Descarta em silencio; a tentativa JA foi contada.
  if coalesce(new.honeypot, '') <> '' then
    return null;
  end if;
  new.honeypot := null;

  -- (d) Normalizacao e hash do email.
  new.email := nullif(btrim(new.email), '');
  if new.email is null then
    raise exception 'Email obrigatorio.' using errcode = '22023';
  end if;
  new.email_hash := encode(
    digest(lower(new.email) || '|guardiao-inscricao-v1', 'sha256'), 'hex');

  -- (e) Abrangencia precisa existir de verdade na malha do IBGE.
  if new.uf is not null then
    new.uf := upper(new.uf);
    if not exists (select 1 from guardiao.municipio_ibge where uf = new.uf) then
      raise exception 'UF inexistente na malha do IBGE.' using errcode = '22023';
    end if;
    new.municipios_ibge := '{}';
  else
    select count(*) into v_validos
      from guardiao.municipio_ibge
     where codigo_ibge = any (new.municipios_ibge);
    if v_validos <> cardinality(new.municipios_ibge) then
      raise exception 'Municipio inexistente na malha do IBGE.' using errcode = '22023';
    end if;
  end if;

  -- (f) Prova de trabalho.
  if new.desafio_id is null then
    raise exception 'Desafio de verificacao ausente.' using errcode = '22023';
  end if;
  select * into v_desafio from guardiao.desafio_pow where id = new.desafio_id for update;
  if not found or v_desafio.usado_em is not null or v_desafio.expira_em < now() then
    raise exception 'Verificacao expirada. Recarregue o formulario e tente de novo.'
      using errcode = '22023';
  end if;
  v_hash := encode(
    digest(v_desafio.salt || ':' || coalesce(new.desafio_nonce, ''), 'sha256'), 'hex');
  if left(v_hash, v_desafio.dificuldade) <> repeat('0', v_desafio.dificuldade) then
    raise exception 'Verificacao invalida.' using errcode = '22023';
  end if;
  update guardiao.desafio_pow set usado_em = now() where id = v_desafio.id;
  new.desafio_nonce := null;

  -- (g) Perfil institucional.
  if new.perfil = 'instituicao' then
    v_dominio := split_part(lower(new.email), '@', 2);
    if v_dominio ~ '(^|\.)(gov|mp|jus|leg|mil|edu)\.br$' then
      new.verificacao := 'dominio_institucional';
    else
      new.verificacao := 'pendente_manual';
    end if;
  else
    new.verificacao := 'nao_aplicavel';
  end if;

  -- (h) Serializa por email antes de checar duplicidade (anti-oraculo).
  perform pg_advisory_xact_lock(hashtextextended(new.email_hash, 42));

  if exists (
    select 1 from guardiao.inscricao_alerta
     where email_hash = new.email_hash and status in ('pendente','confirmado')
  ) then
    return null;
  end if;

  -- (i) Campos de controle sao do servidor, sempre.
  new.status            := 'pendente';
  new.token_confirmacao := gen_random_uuid();
  new.token_gestao      := gen_random_uuid();
  new.confirmado_em     := null;
  new.descadastrado_em  := null;
  new.consentimento_em  := now();
  new.criado_em         := now();

  -- F-1: a janela de 72 horas do double opt-in so faz sentido quando existe
  -- alguem para enviar o email de confirmacao. Enquanto nao existe, apagar o
  -- cadastro em 72 horas e destruir o dado de quem confiou, sem que essa
  -- pessoa jamais tenha tido a chance de confirmar.
  new.expira_em := now() + case
    when guardiao.envio_email_ativo() then interval '72 hours'
    else interval '90 days'
  end;

  return new;
end;
$fn$;

revoke execute on function guardiao.fn_guarda_inscricao() from public;

-- ---------------------------------------------------------------------------
-- 3. Versao do consentimento sobe junto com o texto (G-1.8)
-- ---------------------------------------------------------------------------

drop policy if exists "anon inscreve com consentimento" on guardiao.inscricao_alerta;
create policy "anon inscreve com consentimento"
  on guardiao.inscricao_alerta
  for insert to anon, authenticated
  with check (
    consentimento_lgpd is true
    and consentimento_versao = 'v2-2026-08'
    and perfil in ('cidadao','lideranca','instituicao')
    and status = 'pendente'
    and confirmado_em is null
    and descadastrado_em is null
    and email is not null
    and length(email) between 6 and 254
    and (
      (uf is not null and cardinality(municipios_ibge) = 0)
      or (uf is null and cardinality(municipios_ibge) between 1 and 10)
    )
    and coalesce(length(organizacao), 0) <= 160
    and coalesce(length(orgao), 0) <= 160
    and coalesce(length(area_atuacao), 0) <= 240
  );

-- ---------------------------------------------------------------------------
-- 4. Cobertura real da regra, para o painel nao dizer "monitoradas" (F-2)
-- ---------------------------------------------------------------------------

create or replace view guardiao.vw_kpi_cobertura as
select
  (select count(*) from guardiao.area_protegida where tipo = 'TI')             as tis_na_base,
  (select count(*) from guardiao.area_protegida
    where tipo = 'TI' and fase in ('Regularizada','Homologada'))               as tis_cobertas_pela_regra,
  (select count(distinct gatilho ->> 'ti_nome') from guardiao.alerta_gerado
    where tipo = 'FOCO_PROXIMO_TI')                                            as tis_com_alerta,
  (select count(distinct gatilho ->> 'ti_nome') from guardiao.alerta_gerado
    where tipo = 'FOCO_PROXIMO_TI' and prioridade = 'CRITICA')                 as tis_com_fogo_dentro,
  (select count(*) from guardiao.alerta_gerado where tipo = 'FOCO_PROXIMO_TI') as alertas_ti,
  (select count(*) from guardiao.alerta_gerado where tipo = 'REINCIDENCIA_H3') as alertas_reincidencia,
  (select count(*) from guardiao.alerta_gerado)                                as alertas_total;

comment on view guardiao.vw_kpi_cobertura is
  'Separa "TIs na base" (664) de "TIs cobertas pela regra" (511, fases Regularizada e Homologada). O rotulo "terras indigenas monitoradas" com o numero 664 e falso: 153 poligonos nao tem nenhuma regra olhando para eles. Traz tambem tis_com_fogo_dentro, que e a contagem de EVENTO, mais honesta que a contagem de pixel de satelite.';

grant select on guardiao.vw_kpi_cobertura to anon, authenticated;
