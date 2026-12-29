// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxt/test-utils/module', '@nuxt/ui', '@nuxthub/core'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  hub: {
    db: 'sqlite',
    blob: {
      driver: 'fs',
      dir: '.data/blob',
    },
  },
  vite: {
    optimizeDeps: {
      include: [
        'zod'
      ]
    }
  }
})
