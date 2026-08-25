import { createFileRoute } from "@tanstack/react-router";

/* Componente em como-funciona.lazy.tsx — carregado sob demanda. */
export const Route = createFileRoute("/como-funciona")({
  head: () => ({
    meta: [
      { title: "Como funciona — Guardião da Floresta" },
      {
        name: "description",
        content:
          "Fontes de dados federais, regras de alerta, limites de cobertura e licenças do painel Guardião da Floresta.",
      },
      { property: "og:title", content: "Como funciona — Guardião da Floresta" },
      {
        property: "og:description",
        content:
          "Fontes de dados federais, regras de alerta, limites de cobertura e licenças do painel Guardião da Floresta.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
});
