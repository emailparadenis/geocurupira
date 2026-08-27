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
      { title: "Confirmar cadastro — GeoCurupira" },
      {
        name: "description",
        content:
          "Confirmação do cadastro de alertas do GeoCurupira pelo link enviado por email.",
      },
      { property: "og:title", content: "Confirmar cadastro — GeoCurupira" },
      {
        property: "og:description",
        content: "Confirmação do cadastro de alertas do GeoCurupira.",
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
