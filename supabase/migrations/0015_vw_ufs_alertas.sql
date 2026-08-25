-- APLICADA em 2026-08-25 (guardiao_0015_vw_ufs_alertas). Espelho.
--
-- Parecer do Agente D (Sprint 4), achado 2: o filtro de UF baixava até 500
-- alertas para deduplicar no cliente. Agregação no servidor.

set search_path = guardiao, extensions, public;

create or replace view vw_ufs_alertas
with (security_invoker = true) as
select uf, count(*) as alertas
from alerta_gerado
where uf is not null
group by uf
order by uf;

grant select on vw_ufs_alertas to anon, authenticated, service_role;
