import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/rooms': { target: 'http://127.0.0.1:8001', ws: true }, // live rooms (backend/app/rooms.py, a port of its own); the page's own address is kept for the room server's check
    },
  },
});
