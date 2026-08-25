import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

import { TokenAcao } from "../components/TokenAcao";
import { confirmarInscricao } from "../lib/inscricao";

const buscaSchema = z.object({
  token: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/confirmar")({
  validateSearch: zodValidator(buscaSchema),
  head: () => ({
    meta: [
      { title: "Confirmar cadastro — Guardião da Floresta" },
      {
        name: "description",
        content:
          "Confirmação do cadastro de alertas do Guardião da Floresta pelo link enviado por email.",
      },
      { property: "og:title", content: "Confirmar cadastro — Guardião da Floresta" },
      {
        property: "og:description",
        content: "Confirmação do cadastro de alertas do Guardião da Floresta.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ConfirmarPage,
});

function ConfirmarPage() {
  const { token } = Route.useSearch();
  return (
    <TokenAcao
      token={token}
      titulo="Confirmar cadastro"
      carregando="Confirmando seu cadastro…"
      acao={confirmarInscricao}
    />
  );
}
