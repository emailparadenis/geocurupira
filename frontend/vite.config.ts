// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Variáveis sem prefixo VITE_ só existem no servidor (rotas /lovable/email).
// Carregadas em process.env; nunca expostas ao bundle do cliente.
const serverEnv = loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

export default defineConfig({
  vite: {
    // maplibre-gl cria seu worker a partir de import.meta.url; o pre-bundle
    // do Vite o move para .vite/deps sem o arquivo do worker (404). Servir
    // o pacote sem otimização mantém o worker ao lado do módulo principal.
    optimizeDeps: { exclude: ["maplibre-gl"] },
    resolve: {
      alias: {
        // Cópias aninhadas de `entities` v7 removeram ./lib/decode.js e quebram
        // o SSR do render de email. Fixar na cópia hospedada (v4.5.0).
        "entities/lib/decode.js": path.resolve(__dirname, "node_modules/entities/lib/decode.js"),
        "entities/lib/encode.js": path.resolve(__dirname, "node_modules/entities/lib/encode.js"),
        entities: path.resolve(__dirname, "node_modules/entities"),
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
