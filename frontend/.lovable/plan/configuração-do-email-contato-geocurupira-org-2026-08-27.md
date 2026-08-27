# Configuração do email contato@geocurupira.org

## O que o usuário faz na interface da Lovable
1. Abrir **Cloud → Emails** no editor.
2. Clicar em **Set up email domain**.
3. Informar o domínio raiz: `geocurupira.org`.
4. Aceitar o subdomínio delegado sugerido (ex.: `notify.geocurupira.org`).
5. Adicionar os registros NS indicados no DNS do domínio e aguardar verificação.
6. Criar o remetente `contato@geocurupira.org` quando a Lovable permitir.

## O que eu faço no projeto depois
1. Verificar o domínio de email configurado via `email_domain--check_email_domain_status`.
2. Atualizar o remetente padrão do app para `contato@geocurupira.org` (se houver helper de envio).
3. Validar que a scaffold de email transacional existe e aponta para o domínio correto.
4. Testar build e, se necessário, publicar novamente para ativar as rotas de email.
