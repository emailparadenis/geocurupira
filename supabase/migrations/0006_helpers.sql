-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Migração 0006: funções auxiliares (em `guardiao`)
--
-- comunidades_proximas: usada pela Edge Function motor_alertas para
-- encontrar comunidades cadastradas dentro do raio_alerta_km de um ponto
-- de alerta. Roda com security definer para bypass da RLS, mas retorna
-- apenas os campos estritamente necessários para o envio da notificação.

set search_path = guardiao, extensions, public;

create or replace function comunidades_proximas(
  lat_alvo double precision,
  lng_alvo double precision
)
returns table (
  id                uuid,
  nome              text,
  email_contato     text,
  raio_alerta_km    integer
)
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
begin
  return query
  select
    c.id,
    c.nome,
    c.email_contato,
    c.raio_alerta_km
  from comunidade c
  where c.aceita_alertas = true
    and c.email_contato is not null
    and st_dwithin(
      c.geom::geography,
      st_setsrid(st_makepoint(lng_alvo, lat_alvo), 4674)::geography,
      c.raio_alerta_km * 1000
    );
end;
$$;

-- Restringe execução a service_role
revoke execute on function comunidades_proximas(double precision, double precision) from public, anon, authenticated;
grant execute on function comunidades_proximas(double precision, double precision) to service_role;
