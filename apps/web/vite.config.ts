import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routesDirectory: './src/routes',
      generatedRouteTree: './src/routeTree.gen.ts',
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  optimizeDeps: {
    // @repo/shared is a linked workspace package compiled to CommonJS —
    // without this, Vite serves its dist/index.js raw via /@fs/ instead of
    // running it through esbuild's CJS->ESM interop, so named exports
    // (e.g. adminPermissions) fail to resolve in the browser.
    include: ['@repo/shared'],
  },
})
