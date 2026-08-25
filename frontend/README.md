# Frontend — painel público do Guardião da Floresta

Este diretório existe para fechar a lacuna de **replicabilidade** apontada na
auditoria: até 25/08/2026 o código do painel vivia apenas na plataforma Lovable,
e o repositório declarava licença MIT sem que houvesse de onde copiar.

## O que é

Aplicação React + TypeScript com MapLibre GL JS, consumindo o PostgREST do
schema `guardiao` **exclusivamente com a chave anônima**, sob RLS. Não há
backend próprio: toda a lógica de agregação mora no banco, em views e funções.

## Como rodar

```bash
cd frontend
npm install       # ou bun install
npm run dev
```

Não há variável de ambiente a configurar: a chave anônima é publicável por
desenho (vai no bundle, e não abre nada que a RLS proteja) e está no código,
junto com a URL da API. É a mesma chave documentada no `README.md` da raiz.

```bash
npm run build     # build de produção
```

### O build funciona mesmo fora da plataforma?

Sim, e isso foi verificado, não suposto. A única dependência com cara de
plataforma é `@lovable.dev/vite-tanstack-config`, e ela **está publicada no npm
público sob licença MIT** (consultado o registro em 25/08/2026:
`registry.npmjs.org/@lovable.dev/vite-tanstack-config`, versão 2.15.1, MIT).
Todas as demais são pacotes correntes do ecossistema React/TanStack/MapLibre.

Ou seja: `npm install && npm run build` roda numa máquina qualquer, sem conta na
plataforma. É isso que sustenta a alegação de replicabilidade do edital — antes
desta cópia, o repositório declarava licença MIT sem que houvesse de onde
copiar o painel.

## Relação com a plataforma Lovable

O painel é editado no projeto Lovable `71254537-1b5e-476d-8822-60f35e18f661` e
espelhado aqui. Alguns arquivos são específicos da plataforma e **não** fazem
parte do produto:

| Arquivo | Por que está aqui / por que não está |
| --- | --- |
| `src/lib/lovable-error-reporting.ts`, `src/lib/error-capture.ts` | Instrumentação da plataforma. Mantidos para o espelho ser fiel, mas podem ser removidos num fork |
| `src/routeTree.gen.ts` | Gerado pelo TanStack Router a partir de `src/routes/`. Regenerado no build |
| `bun.lock` | Trava de dependências da plataforma |

## Invariantes que valem para qualquer alteração aqui

Estão gravados também no *project knowledge* do Lovable, para não se perderem
entre sessões. Os três que mais importam:

1. **Nenhum número fixo no código.** Todo número sai de consulta. Os totais
   mudam sozinhos: durante um único sprint o total de alertas foi de 228 para
   246 sem intervenção humana.
2. **Nenhum sucesso simulado.** Nenhuma tela pode dizer que algo aconteceu
   quando não aconteceu. O envio de email por parte do sistema ainda não
   existe, e o painel lê `vw_estado_envio` antes de escolher o texto.
3. **Só a chave anônima.** Service role no cliente é falha grave.
