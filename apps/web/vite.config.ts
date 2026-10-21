import path from 'node:path'
import { readFileSync, statSync } from 'node:fs'
import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { VitePWA } from 'vite-plugin-pwa'

const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')) as {
  version: string
}
const DAY = 60 * 60 * 24

const plantillasProxy = {
  '/plantillas-api': {
    target: process.env.PLANTILLAS_PROXY_TARGET ?? 'http://localhost:3100',
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/plantillas-api/, ''),
  },
}

export default defineConfig(() => ({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(`${pkg.version}-${Date.now()}`),
  },
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routesDirectory: './src/routes',
      generatedRouteTree: './src/routeTree.gen.ts',
    }),
    react(),
    { ...babel({ presets: [reactCompilerPreset()] }), apply: 'build' },
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Operations 360',
        short_name: 'Ops360',
        description: 'Programación y rutas fijas de recolección',
        lang: 'es',
        start_url: '/route-schedule',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fafafa',
        theme_color: '#f97316',
        categories: ['business', 'productivity'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: [
          '**/geist-cyrillic*.woff2',
          '**/geist-vietnamese*.woff2',
          '**/DocumentViewerDialog-*.{js,css}',
          '**/assistant-*.js',
          '**/AuthLayout-*.js',
          '**/Container-*.js',
          '**/{login,register,reset,forgot,verify,accept}-*.js',
          '**/{waste-requests,waste,forms,portal,solicitud}*.js',
          '**/{clients,members,areas,roles,zones,users,audit,parameters,parameter}-*.js',
          '**/{tariffs,treatments,scales,weighing,reports,branding,organizations,system}-*.js',
          '**/{settings.security,transportation,disposal}*.js',
          '**/{WasteRequest,Form,Tariff,Treatment,Scale,Weighing,DisposalSite,Pickup,Portal,CurrencyInput}*.js',
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        manifestTransforms: [
          (entries) => ({
            manifest: entries.filter((entry) => {
              if (!entry.url.endsWith('.js')) return true;
              try {
                return statSync(path.resolve(import.meta.dirname, 'dist', entry.url)).size <= 300 * 1024;
              } catch {
                return true;
              }
            }),
          }),
        ],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/public\//, /^\/plantillas-api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'app-assets',
              expiration: { maxEntries: 250, maxAgeSeconds: 30 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => /cartocdn\.com$/.test(url.hostname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 800, maxAgeSeconds: 30 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'router.project-osrm.org',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'osrm-routes',
              expiration: { maxEntries: 200, maxAgeSeconds: 7 * DAY },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'nominatim.openstreetmap.org',
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: {
        enabled: process.env.VITE_PWA_DEV === 'true',
        type: 'module',
        navigateFallbackAllowlist: [/^\/$/],
      },
    }),
  ],
  build: {
    emptyOutDir: true,
    chunkSizeWarningLimit: 300,
  },
  server: {
    proxy: plantillasProxy,
  },
  preview: {
    port: 4173,
    allowedHosts: ['saxophone-deflator-imprudent.ngrok-free.dev'],
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: false,
      },
      ...plantillasProxy,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@repo/shared': path.resolve(import.meta.dirname, '../../packages/shared/src'),
    },
  },
}))
