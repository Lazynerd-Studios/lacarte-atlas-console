// https://nuxt.com/docs/api/configuration/nuxt-config
// Imported explicitly rather than relying on Nuxt's ambient global: the root
// tsconfig.json extends .nuxt/tsconfig.app.json (so the editor resolves `~`/`@`
// in .vue files), and that app project excludes nuxt.config.* — leaving this file
// in an inferred project where `defineNuxtConfig` is undefined. The import makes
// it resolve under any project, including `tsc --noEmit` on this file alone.
// The generated node types are referenced explicitly for the same reason: the
// per-module `NuxtConfig` keys (`ui`, `colorMode`, `pinia`, ...) are declared by
// .nuxt/types/modules.d.ts, which .nuxt/tsconfig.node.json pulls in but which the
// editor never loads for this file -> TS2353 on those keys.
/// <reference path="./.nuxt/nuxt.node.d.ts" />
import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // Without this, `nuxt dev` blocks on an interactive telemetry prompt the
  // first time it runs and never finishes booting.
  telemetry: false,
  css: ['~/assets/css/main.css'],
  modules: [
    '@nuxt/ui',
    '@pinia/nuxt',
    // @pinia-plugin-persistedstate/nuxt was removed from here. Its final release
    // (1.2.1) declares peer @pinia/nuxt@^0.5 and depends on @nuxt/kit@^3, which
    // conflicts with Nuxt 4 + @pinia/nuxt@0.11 and made `npm install` fail with
    // ERESOLVE. Pinia persistence is registered explicitly in
    // plugins/pinia-persistedstate.client.ts, which is what the app always used.
  ],
  ui: {
    // Skip @nuxt/fonts — all UI text uses Manrope loaded via the Google Fonts
    // import in main.css. The fonts module otherwise resolves/downloads fonts
    // from network providers during module setup, adding ~seconds to startup.
    fonts: false,
  },
  app: {
    head: {
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
    },
  },
  colorMode: {
    preference: 'light',
  },
  runtimeConfig: {
    // Server-only (not exposed to the browser). When apiProxyTarget is set,
    // server/routes/api/[...].ts forwards same-origin /api/** calls to it with
    // the Origin header rewritten to apiProxyOrigin, which is what lets a
    // localhost dev session pass the backend's Better Auth trustedOrigins check.
    // Leave unset in deployments that reach the API directly.
    apiProxyTarget: '',
    apiProxyOrigin: '',
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'https://lacarte.lazynerdstudios.com/api',
      tomtomApiKey: process.env.NUXT_PUBLIC_TOMTOM_API_KEY || '',
      sessionDurationMinutes: Number(process.env.NUXT_PUBLIC_SESSION_DURATION_MINUTES) || 30,
      sessionWarningSeconds: Number(process.env.NUXT_PUBLIC_SESSION_WARNING_SECONDS) || 120,
      sessionCheckIntervalMinutes: Number(process.env.NUXT_PUBLIC_SESSION_CHECK_INTERVAL_MINUTES) || 5,
    },
  },
  router: {
    options: {
      strict: false,
    },
  },
  vite: {
    build: { target: 'esnext' },
    optimizeDeps: {
      include: ['xlsx'],
      esbuildOptions: { target: 'esnext' },
    },
  },
  routeRules: {
    '/login': { ssr: false },
    '/forgot-password': { ssr: false },
    '/pay/**': { ssr: false },
    '/tracking/**': { ssr: false },
  },
})
