import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: [
      'hatchback-mundane-refinish.ngrok-free.dev'
    ],
  },
  preview: {
    host: '0.0.0.0',
  },
})
