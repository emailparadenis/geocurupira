# Texto de consentimento e transparência — cadastro "Seja um Guardião"

Versão **`v2-2026-08`**. Esta string é gravada em
`guardiao.inscricao_alerta.consentimento_versao` e validada pela policy RLS
(migração 0021): mudou o texto, muda a versão e muda a policy. Consentimento
gravado sob rótulo de um texto que ninguém leu é exatamente o defeito que o
versionamento existe para impedir.

Base normativa: Lei nº 13.709/2018 (LGPD), arts. 6º, 7º, 8º, 9º, 18, 33 a 36 e
41; Resolução CD/ANPD nº 2/2022, art. 11.

> **PENDÊNCIA BLOQUEANTE ANTES DE PUBLICAR.** O art. 9º, IV e o art. 41 exigem
> canal de contato **literal e público** do responsável. Remeter a outra página
> não cumpre. Denis precisa decidir qual endereço vai no lugar de
> `contato@geocurupira.org` — endereço definido em 27/08/2026 (ADR-008); era, de preferência, um endereço criado para o
> projeto, não o pessoal — e informar a UF. Enquanto o marcador existir, o
> formulário não deve ir ao ar.

## Por que a versão 2 existe

O parecer de linguagem reprovou a versão 1 por três afirmações que a própria
arquitetura do sistema desmente. Não eram imprecisões de redação: era o único
texto do projeto com efeito jurídico, dirigido a pessoas cujo risco é físico, e
cada frase falhava justamente onde o público tem mais motivo para confiar.

| Afirmação da v1 | Por que era falsa |
| --- | --- |
| "não compartilhamos com ninguém" | Há operadores: Supabase (armazena) e Resend (enviará), este último com transferência internacional |
| "não armazenamos a sua localização" | O sistema grava `ip_hash` e uma linha em `tentativa_cadastro` a cada tentativa; IP é dado pessoal e aproxima localização |
| "fica só um registro sem identificação" | O que fica é `email_hash`, pseudonimizado e reversível por força bruta — dado pessoal na leitura do art. 12 |

E a v1 dizia "Enviamos um email para você" numa tela em que **nada** era
enviado, enquanto o expurgo apagava o cadastro em 72 horas. Corrigido na raiz
pela migração 0021: enquanto não houver remetente, a inscrição vive 90 dias.

---

## Texto exibido no formulário (visível, não atrás de link)

**O que coletamos**
Seu email, se você é morador, liderança de comunidade ou trabalha em uma
instituição, e os municípios — ou o estado — onde você quer receber alertas.
Se for de instituição, também o órgão e a área de atuação.

**O que NÃO pedimos**
Não pedimos o endereço da sua casa, nem seu nome completo, nem seu documento,
nem a sua localização exata. A menor área que registramos é o município.

Isso é de propósito. Este projeto existe para proteger quem defende a floresta.
Um banco de dados que dissesse onde essas pessoas moram seria parte do
problema.

**O que o sistema registra sozinho**
Para impedir que um robô encha o cadastro de endereços falsos, o sistema guarda
um código embaralhado do número da sua conexão com a internet (o IP), junto com
a data e a hora da tentativa. O número em si nunca é gravado, e o código
embaralhado não é usado para saber quem é você nem onde você está. Esse
registro é apagado depois de 2 dias.

**Para que usamos**
Só para avisar você quando um satélite detectar sinal de fogo (o que o INPE
chama de *foco de calor*) dentro ou perto das terras indígenas que você
escolheu. Nada além disso. Não vendemos, não cedemos e não entregamos seu email
a ninguém que queira usá-lo para outra coisa — nem a órgão público, nem a
empresa.

Duas empresas encostam no seu email porque o serviço não funciona sem elas: a
que guarda o banco de dados (Supabase, servidores no Brasil) e a que vai
disparar os emails (Resend, servidores nos Estados Unidos). Elas só podem
tratar seu dado para essa finalidade e sob nossa instrução. Se trocarmos de
fornecedor, atualizamos esta página.

**Por quanto tempo guardamos**
Enquanto o envio de email não estiver ativo, guardamos seu cadastro por até 90
dias e depois apagamos automaticamente. Quando o envio for ligado, você
receberá um pedido de confirmação: confirmando, guardamos enquanto você quiser
receber os alertas; não confirmando em 72 horas, apagamos tudo.

**Como sair**
É de graça e vale como retirada da sua autorização. Enquanto não houver email,
escreva para o contato abaixo e apagamos seu registro na hora. Quando o envio
começar, todo email trará um link para sair da lista, com o mesmo efeito
imediato: seu email, sua organização e seus dados de contato são apagados na
hora, não no fim do mês.

Fica guardado um código embaralhado, feito a partir do seu email, que serve
para uma coisa só: não voltarmos a mandar alerta para quem pediu para sair.
Esse código não permite reconstruir seu endereço, mas a lei ainda o trata como
dado seu, e você pode pedir que ele também seja apagado pelo contato abaixo.
Esse registro é apagado sozinho depois de 90 dias.

**Quem responde por isto**
Denis Moura de Oliveira Rocha, autor e responsável pelo projeto Guardião da
Floresta — Amazonas (AM).

Para pedir seus dados, saber se existem, corrigir, apagar, saber como foram
usados, levar seu email para outro serviço ou retirar sua autorização, escreva
para: **contato@geocurupira.org**. Respondemos em até 15 dias.

Se preferir, você também pode reclamar diretamente à Autoridade Nacional de
Proteção de Dados (ANPD), pelo site gov.br/anpd.

**Base legal**
Consentimento — art. 7º, I da Lei 13.709/2018.

**Situação do envio, hoje**
Nenhuma mensagem saiu deste sistema até agora. O provedor de envio ainda está
sendo contratado. Seu cadastro fica guardado e parado até lá.

---

### Caixa de consentimento (obrigatória, não pré-marcada)

> [ ] Li e concordo com o uso do meu email para receber alertas do Guardião da
> Floresta, nas condições acima. Sei que posso sair a qualquer momento, de
> graça.

Requisitos de implementação, não negociáveis:

- A caixa nasce **desmarcada**. Consentimento pré-marcado não é livre (art. 8º).
- O botão de envio fica desabilitado enquanto ela não for marcada, e o motivo é
  dito em texto, não só pela cor do botão.
- O texto acima fica **na página**, não atrás de um "leia os termos".
- `consentimento_versao` viaja `v2-2026-08` e a policy RLS recusa qualquer
  outra coisa. É o servidor que decide, não o cliente.

---

## Texto da tela de sucesso

O painel lê `guardiao.vw_estado_envio` e escolhe entre duas versões. **Nunca**
mostre a segunda enquanto `envio_email_ativo` for `false`.

### Enquanto `envio_email_ativo = false` (situação de hoje)

> **Cadastro recebido — e ainda não ativo.**
>
> Guardamos sua inscrição, mas ainda **não** enviamos email de confirmação: o
> provedor de envio está sendo contratado e nenhuma mensagem saiu deste sistema
> até hoje. Enquanto isso, seu cadastro fica parado, sem receber nada.
>
> Assim que o envio for ligado, você receberá o pedido de confirmação neste
> endereço. Se em 90 dias isso não tiver acontecido, apagamos seu email
> automaticamente e você não precisa fazer nada.

### Quando `envio_email_ativo = true`

> **Falta um passo.** Acabamos de enviar um email para você. Abra e clique no
> link para confirmar seu cadastro. Se não confirmar em 72 horas, apagamos o
> cadastro.
>
> Não achou o email? Procure na caixa de spam ou lixo eletrônico.

## Texto de erro do limite de tentativas

O banco devolve HTTP **429** com uma mensagem sem acentuação, porque as
migrações evitam acento por segurança de codificação. Essa string é **mensagem
de máquina**: o painel renderiza texto próprio a partir do status 429, e não
repassa a do banco. Assim copy é copy e migração é migração.

> Você tentou se cadastrar várias vezes seguidas. Espere cerca de uma hora e
> tente de novo.

Redação única, em toda parte. Antes desta versão havia três diferentes — no
banco, neste documento e na interface.

## Invariante editorial

Proibido qualquer texto que afirme ou sugira que uma mensagem foi enviada, que
um alerta chegou a alguém, ou que um órgão foi acionado. Nada disso acontece
hoje. Frustrar com a verdade é melhor do que agradar com mentira — e, neste
projeto, mentir para quem se cadastra é mentir para quem corre risco.
