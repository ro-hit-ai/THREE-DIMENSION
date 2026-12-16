// Dev server for the base-mesh TEST PAGE only (mesh-test.html). The main app keeps using vite.config.js and port 5173.
//   npx vite --config vite.meshtest.config.js      then open http://localhost:5190/mesh-test.html
// The sample model is not in git. It is read from MESH_GLB, or from the temp folder below.
import fs from 'node:fs';
import { defineConfig } from 'vite';

const GLB = process.env.MESH_GLB || 'D:/avatar_tmp/mesh_test/mpfb.glb';

const serveModel = {
  name: 'serve-test-model',
  configureServer(server) {
    server.middlewares.use('/test-model.glb', (req, res) => {
      fs.stat(GLB, (err, st) => {
        if (err) { res.statusCode = 404; res.end('Model file not found'); return; }
        res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
        fs.createReadStream(GLB).pipe(res);
      });
    });
  },
};

export default defineConfig({
  cacheDir: 'node_modules/.vite-meshtest', // so it can run next to the main dev server
  plugins: [serveModel],
  server: {
    port: 5190,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } },
  },
});
