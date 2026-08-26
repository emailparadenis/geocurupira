-- Correção da 0024: o gatilho chamava guardiao.hash_ip_requisicao(), que não
-- existe. A função real do projeto — a mesma que o cadastro por email usa,
-- e que lê cf-connecting-ip com o XFF invertido como reserva — é
-- guardiao.fn_ip_hash(). Sem isto o gatilho falharia na primeira assinatura.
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
  if coalesce(new.honeypot, '') <> '' then
    return null;
  end if;
  new.honeypot := null;

  v_ip_hash := guardiao.fn_ip_hash();
  new.ip_hash := v_ip_hash;

  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip_hash, 'push');

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'push' and criado_em > now() - interval '1 hour';
  if v_n > 10 then
    raise exception 'Muitas assinaturas a partir desta conexao. Tente mais tarde.'
      using errcode = '53400';
  end if;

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
