import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Caminhos relativos no build: dist abre em qualquer host/pasta, inclusive HTTPS.
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    // O hostname de preview entra pela variável __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS.
    allowedHosts: ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? '')
      .split(',')
      .filter(Boolean),
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? '')
      .split(',')
      .filter(Boolean),
  },
})
