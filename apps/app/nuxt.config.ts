import tailwindcss from '@tailwindcss/vite'

// Splitbit: one Nuxt app. The browser app is a SPA (ssr: false); the API lives in
// server/api/v1 as Nitro routes, and the data collector's jobs start from a Nitro plugin.
const WORKSPACE = ['@splitbit/core', '@splitbit/shared']

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  devtools: { enabled: false },
  telemetry: false,
  css: ['~/assets/css/main.css'],
  devServer: { host: '127.0.0.1', port: 5173 },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: "Splitbit: who wins and who pays in Solana's long tail",
      bodyAttrs: { class: 'bg-paper text-ink' },
      meta: [
        { name: 'description', content: 'A daily public receipt of who captures the value of new Solana tokens: devs, snipers, smart money or retail.' },
      ],
      link: [{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: { exclude: WORKSPACE },
  },
  build: { transpile: WORKSPACE },
  nitro: {
    preset: 'node-server',
    // The workspace packages export raw TypeScript: bundle them instead of loading them from node_modules.
    externals: { inline: WORKSPACE },
    esbuild: { options: { target: 'es2022' } },
  },
  typescript: {
    tsConfig: { compilerOptions: { allowImportingTsExtensions: true, noUncheckedIndexedAccess: true } },
    nodeTsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
    sharedTsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
  },
})
