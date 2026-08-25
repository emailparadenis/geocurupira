import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

import { TokenAcao } from "../components/TokenAcao";
import { descadastrarInscricao } from "../lib/inscricao";

const buscaSchema = z.object({
  token: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/descadastrar")({
  validateSearch: zodValidator(buscaSchema),
  head: () => ({
    meta: [
      { title: "Cancelar alertas — Guardião da Floresta" },
      {
        name: "description",
        content:
          "Cancelamento do envio de alertas do Guardião da Floresta pelo link enviado por email.",
      },
      { property: "og:title", content: "Cancelar alertas — Guardião da Floresta" },
      {
        property: "og:description",
        content: "Cancelamento do envio de alertas do Guardião da Floresta.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DescadastrarPage,
});

function DescadastrarPage() {
  const { token } = Route.useSearch();
  return (
    <TokenAcao
      token={token}
      titulo="Cancelar alertas"
      carregando="Removendo seu cadastro…"
      acao={descadastrarInscricao}
      automatico={false}
      rotuloConfirmar="Confirmar cancelamento"
      avisoAntes="Esta página ainda não cancelou seu cadastro. Se você confirmar, seu email, sua organização e seus dados de contato serão removidos da lista de alertas. A ação só começa depois do clique no botão abaixo."
    />
  );
}
