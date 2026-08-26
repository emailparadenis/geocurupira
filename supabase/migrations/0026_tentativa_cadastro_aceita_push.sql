-- Correção da 0024: o livro-caixa do rate-limit só aceitava 'cadastro' e
-- 'desafio'. A assinatura de push usa a mesma contagem por IP e precisa do
-- próprio tipo — sem isso a primeira assinatura falha na trava de abuso.
alter table guardiao.tentativa_cadastro drop constraint if exists tentativa_cadastro_tipo_check;
alter table guardiao.tentativa_cadastro
  add constraint tentativa_cadastro_tipo_check
  check (tipo = any (array['cadastro','desafio','push']));
