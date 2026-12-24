import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = { target: 'http://127.0.0.1:8765', changeOrigin: true, headers: { origin: 'http://127.0.0.1:8765' } }

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': api, '/media': api } },
})
