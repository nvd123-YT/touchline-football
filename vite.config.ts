import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApi } from './server/espn.mjs';

function touchlineApi(): Plugin {
  return {
    name: 'touchline-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const originalUrl = req.originalUrl || req.url || '/';
        const pathname = originalUrl.split('?')[0];
        if (pathname !== '/api' && !pathname.startsWith('/api/')) {
          next();
          return;
        }
        const url = new URL(originalUrl, 'http://127.0.0.1');
        try {
          await handleApi(req, res, url);
        } catch (error) {
          console.error('[api middleware]', error);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Unexpected API error.' }));
          } else {
            res.end();
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), touchlineApi()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
