import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Lets an HTTPS tunnel (ngrok / Cloudflare) reach the dev server for phone testing
    allowedHosts: true,
    // Frontend calls /api/...; Vite forwards them to the Express backend
    proxy: { '/api': 'http://localhost:4000' },
  },
});
