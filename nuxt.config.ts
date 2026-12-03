export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: true },

  modules: [
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
  ],

  components: [
    { path: '~/components/ui', pathPrefix: false, ignore: ['**/index.ts'] },
    { path: '~/components' },
  ],

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      title: 'Harbor — Inmobarco',
      meta: [
        { name: 'description', content: 'Plataforma interna de operaciones inmobiliarias' }
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/isotipo.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Quicksand:wght@300;400;500;600;700&display=swap' }
      ]
    }
  },

  runtimeConfig: {
    // Privadas: solo existen en server/ (funciones de Netlify), nunca llegan al navegador.
    // Nuby: el secret del cliente OAuth2 da acceso a contratos, facturas y contabilidad.
    nubyInstance: '', // NUXT_NUBY_INSTANCE, ej. inmobarco.nuby.app
    nubyClientId: '', // NUXT_NUBY_CLIENT_ID
    nubyClientSecret: '', // NUXT_NUBY_CLIENT_SECRET
    // Mismo secreto y algoritmo con que la API propia firma el access token;
    // server/ lo usa para leer el rol del usuario sin confiar en el navegador.
    jwtSecret: '', // NUXT_JWT_SECRET
    jwtAlgorithm: 'HS256', // NUXT_JWT_ALGORITHM

    public: {
      wasiApiUrl: '',
      wasiApiToken: '',
      wasiApiId: '',
      apiBaseUrl: '',
      apiToken: '',
      n8nWebhookCreateAppointment: '',
      cardUrl: '',
      encryptionKey: '',
      encryptionSalt: '',
      appName: 'Harbor',
      appEnv: 'development',
    }
  },

  typescript: {
    strict: true,
  },

  compatibilityDate: '2025-01-01',
})
