import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { adminApi } from './server/vitePlugin.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), adminApi()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  test: { environment: 'node', testTimeout: 30000 },
})
