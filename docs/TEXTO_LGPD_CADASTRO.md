# Texto de consentimento e transparência — cadastro "Seja um Guardião"

Versão `v1-2026-08`. Esta string é gravada em
`guardiao.inscricao_alerta.consentimento_versao` e validada pela policy RLS:
mudou o texto, muda a versão e muda a policy. Consentimento sem versão
rastreável não é consentimento informado.

Base normativa: Lei nº 13.709/2018 (LGPD), arts. 6º, 7º, 8º, 9º e 18.

---

## Texto exibido no formulário (visível, não escondido atrás de link)

**O que coletamos**
Seu email, o perfil que você escolher (cidadão, liderança comunitária ou
instituição) e os municípios — ou o estado — sobre os quais você quer receber
alertas. Para instituições, também o órgão e a área de atuação.

**O que NÃO coletamos**
Não pedimos e não armazenamos o endereço da sua casa nem a sua localização. A
menor área que registramos é o município. Isso é deliberado: este projeto existe
para proteger quem defende a floresta, e uma base de dados que localizasse essas
pessoas seria parte do problema, não da solução.

**Para que usamos**
Só para enviar alertas de focos de calor sobre terras indígenas nas áreas que
você escolheu. Não usamos para mais nada, não cruzamos com outras bases e não
compartilhamos, vendemos ou cedemos seus dados a ninguém — nem a órgão público,
nem a empresa.

**Por quanto tempo guardamos**
Se você não confirmar o cadastro pelo link do email em 72 horas, apagamos tudo
automaticamente. Se confirmar, guardamos enquanto você quiser receber os
alertas.

**Como sair**
Todo email traz um link de descadastro. Ao clicar, seu email e seus demais dados
de contato são apagados na hora, não no fim do mês. Fica só um registro sem
identificação, para nossa auditoria.

**Quem é o responsável**
Denis Moura de Oliveira Rocha, autor do projeto. Contato para exercer os
direitos da LGPD (acesso, correção, eliminação, informação sobre uso):
o mesmo endereço indicado na página "Como funciona".

**Situação do envio, hoje**
O envio automático de alertas ainda está sendo ativado junto ao provedor de
email. Seu cadastro fica guardado e confirmado; avisaremos assim que o primeiro
alerta sair. Nenhum alerta foi enviado até aqui.

---

### Caixa de consentimento (obrigatória, não pré-marcada)

> [ ] Li e concordo com o uso do meu email para receber alertas do Guardião da
> Floresta, nas condições acima. Sei que posso sair a qualquer momento pelo link
> em qualquer email.

Requisitos de implementação, não negociáveis:

- A caixa nasce **desmarcada**. Consentimento pré-marcado não é livre (art. 8º).
- O botão de envio fica desabilitado enquanto ela não for marcada, e o motivo é
  dito em texto, não só pela cor do botão.
- O texto acima fica **na página**, não atrás de um "leia os termos".
- `consentimento_lgpd` viaja `true` e a policy RLS recusa o insert se vier
  qualquer outra coisa. É o servidor que decide, não o cliente.

---

## Texto da tela de sucesso

> **Falta um passo.** Enviamos um email para você. Clique no link de confirmação
> para ativar o cadastro — sem isso ele é apagado em 72 horas.
>
> O envio automático de alertas ainda está sendo ativado junto ao provedor de
> email. Assim que sair o primeiro, ele chega para você.

Proibido, e vale como invariante: qualquer texto que afirme ou sugira que
alertas já estão sendo enviados. Simular sucesso aqui é o mesmo erro que
fabricar um número no painel.

## Texto de erro do rate-limit

> Recebemos muitos cadastros desta conexão agora há pouco. Tente novamente
> daqui a uma hora.

Erro honesto e específico. Nunca uma tela de sucesso falsa para "não frustrar o
usuário" — frustrar é melhor do que mentir.
