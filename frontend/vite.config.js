import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  define: { __FRIENDS__: JSON.stringify(mode === 'friends') }, // npm run build:friends (src/friends.js)
  build: { rolldownOptions: {
    input: { main: 'index.html', 'magic-mirror': 'magic-mirror.html' }, // Magic Mirror is a page of its own (src/tryon/), on the friends' page too: its button is there
    output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]build/ }] } },
  } }, // three is a file of its own: it stays in the browser when only the app changed
  worker: { format: 'es' }, // the face tracker (src/mirror/tracker.worker.js)
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/rooms': { target: 'http://127.0.0.1:8001', ws: true }, // live rooms (backend/app/rooms.py, a port of its own); the page's own address is kept for the room server's check
    },
  },
}));
