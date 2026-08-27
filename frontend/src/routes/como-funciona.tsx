import { createFileRoute } from "@tanstack/react-router";

/* Componente em como-funciona.lazy.tsx — carregado sob demanda. */
export const Route = createFileRoute("/como-funciona")({
  head: () => ({
    meta: [
      { title: "Como funciona — GeoCurupira" },
      {
        name: "description",
        content:
          "Fontes de dados federais, regras de alerta, limites de cobertura e licenças do painel GeoCurupira.",
      },
      { property: "og:title", content: "Como funciona — GeoCurupira" },
      {
        property: "og:description",
        content:
          "Fontes de dados federais, regras de alerta, limites de cobertura e licenças do painel GeoCurupira.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
});
