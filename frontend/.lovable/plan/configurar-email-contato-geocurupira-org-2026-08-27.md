# Configurar email contato@geocurupira.org

## Confirmação
Sim, o assistente aberto na imagem é o lugar certo. Ele já detectou `geocurupira.org` e propõe delegar o subdomínio `notify.geocurupira.org` à Lovable, com os emails aparecendo como enviados de `@geocurupira.org`.

## Passo 1 — Delegar o domínio de envio
1. No assistente atual, manter `geocurupira.org` como domínio raiz.
2. Confirmar o subdomínio sugerido `notify.geocurupira.org`.
3. Clicar em **Set up domain**.
4. Adicionar os registros NS exibidos no DNS do `geocurupira.org` (se o domínio não foi comprado na Lovable).
5. Aguardar a verificação DNS (pode levar até 72 horas, mas costuma ser minutos).

## Passo 2 — Scaffold de templates de email no projeto
Depois que o domínio for configurado no assistente:
1. Executar `email_domain--scaffold_transactional_email_templates` para criar o registry, helper de envio e preview de templates.
2. Verificar se os pacotes `@lovable.dev/email-js@0.1.0`, `@react-email/components` e `@react-email/render` estão instalados.

## Passo 3 — Definir remetente contato@geocurupira.org
1. No helper de envio gerado (`src/lib/email-templates/send-email.ts`), ajustar o remetente padrão para `contato@geocurupira.org`.
2. Garantir que o domínio de envio (`SENDER_DOMAIN`) continue apontando para `notify.geocurupira.org`, pois é por lá que a Lovable gerencia SPF/DKIM/DMARC.
3. Se o app tiver algum template de confirmação de inscrição, atualizar o `from` para `contato@geocurupira.org`.

## Passo 4 — Validar
1. Verificar status do domínio via `email_domain--check_email_domain_status`.
2. Rodar build local para garantir que não há erros de importação.
3. Publicar o projeto para ativar as rotas de email.
4. Testar envio de um email transacional (por exemplo, confirmação de inscrição) e confirmar entrega na caixa de entrada.

## Observação importante
O envio automático de alertas por email ainda não está ativo no app (conforme invariante do projeto). Configurar `contato@geocurupira.org` agora prepara a infraestrutura para quando essa funcionalidade for habilitada no futuro.
