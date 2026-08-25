import { createFileRoute, Link } from "@tanstack/react-router";

import { InscricaoForm } from "../components/InscricaoForm";

export const Route = createFileRoute("/seja-guardiao")({
  head: () => ({
    meta: [
      { title: "Receba os alertas — cadastro | Guardião da Floresta" },
      {
        name: "description",
        content:
          "Cadastre seu email para receber alertas de focos de calor dentro e perto das terras indígenas, nos municípios ou no estado que você escolher.",
      },
      { property: "og:title", content: "Receba os alertas — Guardião da Floresta" },
      {
        property: "og:description",
        content:
          "Cadastro público para receber alertas de focos de calor dentro e perto das terras indígenas no Brasil.",
      },
      { property: "og:type", content: "website" },

    ],
  }),
  component: SejaGuardiaoPage,
});

function SejaGuardiaoPage() {
  return (
    <main className="doc-page">
      <div className="doc-container form-container">
        <Link to="/" className="doc-back">
          ← Voltar ao mapa
        </Link>

        <header className="doc-header">
          <h1>Receba os alertas</h1>
          <p className="doc-lead">
            Receba por email os alertas de focos de calor nas áreas que você
            escolher. O cadastro é público, gratuito e pode ser cancelado a
            qualquer momento.
          </p>
        </header>


        <InscricaoForm />
      </div>
    </main>
  );
}
