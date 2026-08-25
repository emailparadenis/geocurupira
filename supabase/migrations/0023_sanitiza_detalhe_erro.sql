-- Item 13 do backlog: sanitizar guardiao.notificacao.detalhe_erro.
--
-- Motivo: quando o provedor de email entrar, a implementacao natural e gravar
-- a mensagem de erro do provedor nesta coluna. Respostas SMTP carregam o
-- destinatario em claro ("550 <fulano@org.br> user unknown"), o que colocaria
-- PII numa coluna de log — justamente o dado que destinatario_hash existe para
-- NAO guardar em claro.
--
-- A trava entra ANTES do codigo que escreveria: hoje registrarNotificacao()
-- nem preenche detalhe_erro. Protecao que depende de alguem lembrar de chamar
-- um sanitizador nao e protecao.
--
-- Tres travas independentes, no espirito da 0018:
--   1. gatilho BEFORE que REDIGE (preserva o diagnostico, remove o endereco);
--   2. CHECK que RECUSA email em claro (vale mesmo se o gatilho for removido);
--   3. CHECK de tamanho (log nao cresce sem limite e a superficie e menor).
-- O gatilho roda antes das constraints, entao as tres compoem em vez de brigar.

create or replace function guardiao.sanitizar_detalhe_erro(txt text)
returns text
language sql
immutable
strict
set search_path = pg_catalog, pg_temp
as $$
  select nullif(
    left(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            btrim(txt),
            -- (1) email percent-encoded (user%40dominio.tld). Vem antes porque
            -- '%' e caractere valido de local-part e atrapalharia o padrao (2).
            '[A-Za-z0-9._+-]+%40[A-Za-z0-9.-]+\.[A-Za-z]{2,}',
            '[email removido]',
            'gi'
          ),
          -- (2) email comum.
          '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',
          '[email removido]',
          'gi'
        ),
        -- (3) rede de seguranca: endereco entre <> sem TLD valido, como
        -- <fulano@localhost>, que os padroes acima nao pegam.
        '<[^>@]*@[^>]*>',
        '<[email removido]>',
        'g'
      ),
      300
    ),
    ''
  );
$$;

comment on function guardiao.sanitizar_detalhe_erro(text) is
  'Remove enderecos de email de uma mensagem de erro de envio e limita a 300 '
  'caracteres. Preserva codigo e motivo (ex.: "550 ... user unknown"), que sao '
  'o que serve para diagnostico. Limite conhecido: local-part solto, sem '
  'dominio, nao e detectavel sem falso positivo.';

create or replace function guardiao.trg_notificacao_sanitiza()
returns trigger
language plpgsql
set search_path = guardiao, pg_catalog, pg_temp
as $$
begin
  new.detalhe_erro := guardiao.sanitizar_detalhe_erro(new.detalhe_erro);
  return new;
end;
$$;

drop trigger if exists trg_notificacao_sanitiza on guardiao.notificacao;
create trigger trg_notificacao_sanitiza
  before insert or update on guardiao.notificacao
  for each row execute function guardiao.trg_notificacao_sanitiza();

alter table guardiao.notificacao
  drop constraint if exists notificacao_detalhe_erro_sem_email,
  drop constraint if exists notificacao_detalhe_erro_tamanho,
  drop constraint if exists notificacao_destinatario_hash_formato;

alter table guardiao.notificacao
  add constraint notificacao_detalhe_erro_sem_email check (
    detalhe_erro is null
    or (
      detalhe_erro !~* '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
      and detalhe_erro !~* '[A-Za-z0-9._+-]+%40[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
    )
  ),
  add constraint notificacao_detalhe_erro_tamanho check (
    detalhe_erro is null or length(detalhe_erro) <= 300
  ),
  -- destinatario_hash e sha256 em hex (o que hashString() do motor produz).
  -- 'removido:<id>' fica aceito para um eventual expurgo de LGPD, no mesmo
  -- desenho que inscricao_alerta.email_hash ja usa no descadastro.
  add constraint notificacao_destinatario_hash_formato check (
    destinatario_hash ~ '^[0-9a-f]{64}$'
    or destinatario_hash like 'removido:%'
  );

comment on column guardiao.notificacao.detalhe_erro is
  'Motivo da falha de envio, JA sanitizado pelo gatilho trg_notificacao_sanitiza: '
  'sem endereco de email e no maximo 300 caracteres. Nunca gravar PII aqui — '
  'o destinatario vive apenas em destinatario_hash.';
