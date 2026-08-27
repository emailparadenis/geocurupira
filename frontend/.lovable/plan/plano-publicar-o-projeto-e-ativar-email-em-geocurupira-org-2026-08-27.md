# Plano: publicar o projeto e ativar email em geocurupira.org

## Situação atual
- Domínio customizado **geocurupira.org** já está conectado e ativo na Lovable.
- Projeto ainda **não está publicado**; por isso o domínio customizado ainda não serve o painel.
- **Lovable Cloud habilitado** agora; isso libera a infraestrutura de email gerenciada.
- Nenhum domínio de envio de email configurado ainda.

## Objetivo
Publicar o Guardião da Floresta no domínio geocurupira.org e configurar um endereço de email de envio para o projeto, de preferência `contato@geocurupira.org`.

## Fase 1 — Publicar o projeto
1. Publicar o projeto pela interface da Lovable.
2. Aguardar a propagação e confirmar que `https://geocurupira.org` e `https://www.geocurupira.org` carregam o painel.
3. Definir o domínio primário (provavelmente `www.geocurupira.org` ou o apex, conforme preferência).

## Fase 2 — Configurar o domínio de envio de email
1. Abrir o fluxo de configuração de email da Lovable (**Cloud → Emails → Set up email domain**).
2. O domínio de envio será um subdomínio delegado à Lovable, por exemplo `notify.geocurupira.org`. A Lovable gerencia SPF, DKIM e DMARC nesse subdomínio automaticamente.
3. Adicionar os registros NS solicitados pela Lovable no DNS do domínio geocurupira.org (se o domínio foi comprado na Lovable, a delegação pode ser automática; se foi registrado fora, adicionar manualmente).
4. Aguardar a verificação DNS (pode levar até 72 horas, mas geralmente é mais rápido).

## Fase 3 — Endereço desejado `contato@geocurupira.org`
- O modelo da Lovable costuma provisionar endereços no subdomínio delegado (ex: `contato@notify.geocurupira.org`), não diretamente no apex.
- Para ter **exatamente** `contato@geocurupira.org`, será necessário:
  - Verificar se a Lovable oferece a opção de usar o domínio raiz como domínio de envio (algumas contas/planos permitem).
  - Caso contrário, configurar um serviço de email externo (Google Workspace, Zoho, etc.) para `contato@geocurupira.org` e usar o subdomínio `notify.geocurupira.org` apenas para os emails transacionais do app.
- **Não prometo** que `contato@geocurupira.org` seja possível sem conflito de MX/NS; isso depende do plano e das opções exibidas no setup.

## Fase 4 — Validar e testar
1. Confirmar o status do domínio de email via `Cloud → Emails`.
2. Se o endereço `contato@geocurupira.org` (ou alternativa) for validado, testar envio.
3. Atualizar o projeto para usar o remetente validado em eventuais emails transacionais (ex: confirmação de inscrição, quando o envio automático for ativado no futuro).

## Próximo passo
Aprovar este plano para que eu execute a publicação e abra o setup de email. Se você quiser priorizar exatamente `contato@geocurupira.org` (mesmo que exija serviço externo), me avise.
