import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Standalone Vite config — no external platform-specific config packages.
// Composes the same plugins TanStack Start apps normally need:
//   - tailwindcss (Tailwind v4)
//   - vite-tsconfig-paths (resolves the "@/*" -> "./src/*" alias from tsconfig.json)
//   - tanstackStart (SSR/server-functions; entry redirected to src/server.ts,
//     our error-wrapping SSR entry — see that file for why)
//   - nitro (build-only; produces the deployable server bundle. Uses the
//     Node-server preset — a persistent Node process is required because
//     this app runs real AI/NLP inference (onnxruntime-node), PDF parsing,
//     and jsdom-based HTML extraction, none of which work on edge/Workers
//     runtimes. Change `preset` below if deploying elsewhere, e.g. "vercel"
//     or "netlify" — but avoid Cloudflare/edge presets given the above.
//   - @vitejs/plugin-react (JSX/Fast Refresh)
export default defineConfig(async ({ command }) => {
  const plugins = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
    }),
  ];

  // Nitro only matters for `vite build` (it produces the deployable server
  // bundle); skip it in dev so it can't interfere with the Vite dev server.
  if (command === "build") {
    const { nitro } = await import("nitro/vite");
    // serverDir enables Nitro's native file-based API routes (server/api/**,
    // server/routes/**) — used for the public blocklist feed, which must be
    // pollable by external firewalls/EDR agents, not gated behind our
    // session-authenticated TanStack Start server functions.
    plugins.push(nitro({ preset: "node-server", serverDir: "./server" }));
  }

  plugins.push(viteReact());

  return {
    css: { transformer: "lightningcss" as const },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    server: {
      host: true,
      port: 8080,
    },
    plugins,
  };
});
