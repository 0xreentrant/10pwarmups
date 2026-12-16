import { copyFile, mkdir, readFile } from "node:fs/promises"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"
import { routeShellPaths, warmupIdsFromSeed } from "./vite/routeShells"

const base = "/"
const tailscaleHost = process.env.TAILSCALE_HOST
const tailscaleServeHost = process.env.TAILSCALE_SERVE_HOST?.replace(/\.$/, "")

export default defineConfig({
  base,
  server: {
    port: 5174,
    strictPort: true,
    ...(tailscaleHost && {
      host: tailscaleHost,
      hmr: { host: tailscaleHost },
    }),
    ...(tailscaleServeHost && {
      allowedHosts: [tailscaleServeHost, ".ts.net"],
      hmr: {
        protocol: "wss",
        host: tailscaleServeHost,
        clientPort: Number(process.env.TAILSCALE_SERVE_PORT ?? 443),
      },
    }),
    proxy: {
      "/auth": "http://127.0.0.1:3101",
      "/api": "http://127.0.0.1:3101",
    },
  },
  preview: {
    port: 5174,
    strictPort: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon-180x180.png",
        "icon-192x192.png",
        "icon-512x512.png",
        "updates.html",
      ],
      manifest: {
        name: "10th Planet Warmup Trainer",
        short_name: "Warmups",
        description: "Train 10th Planet warmup sequences offline",
        theme_color: "#c0392b",
        background_color: "#0f0f0f",
        display: "standalone",
        start_url: base,
        scope: base,
        icons: [
          {
            src: "icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,woff}"],
        navigateFallback: "index.html",
      },
    }),
    {
      name: "static-route-shells",
      apply: "build",
      closeBundle: {
        // After the service worker is generated, so the shells stay out of its precache.
        order: "post",
        sequential: true,
        async handler() {
          const ids = warmupIdsFromSeed(await readFile("server/seed.sql", "utf8"))
          if (!ids.length) throw new Error("No warmups in server/seed.sql for the route shells")
          for (const route of routeShellPaths(ids)) {
            await mkdir(`dist/${route}`, { recursive: true })
            // route.html answers /route without a redirect, route/index.html answers /route/.
            await copyFile("dist/index.html", `dist/${route}.html`)
            await copyFile("dist/index.html", `dist/${route}/index.html`)
          }
        },
      },
    },
  ],
})
