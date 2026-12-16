import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local stand-ins for what Netlify does in production:
//   /data/*      -> the snapshot files in ./data (in production: proxied from the repo's data branch)
//   /api/quotes  -> the same function Netlify runs (reads FINNHUB_API_KEY from your shell or .env)
function murmurLocal() {
  const serve = (server) => {
    server.middlewares.use(async (req, res, next) => {
      const url = (req.url || '').split('?')[0];
      if (url.startsWith('/data/')) {
        const file = normalize(join(process.cwd(), url));
        if (file.startsWith(join(process.cwd(), 'data')) && existsSync(file) && statSync(file).isFile()) {
          res.setHeader('content-type', 'application/json; charset=utf-8');
          createReadStream(file).pipe(res);
          return;
        }
        res.statusCode = 404;
        res.end('not found');
        return;
      }
      if (url === '/api/quotes') {
        try {
          const { loadEnv } = await import('./scripts/lib/env.mjs');
          loadEnv();
          const { default: handler } = await import('./netlify/functions/quotes.mjs');
          const out = await handler();
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await out.text());
        } catch {
          res.statusCode = 200;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ ok: false, quotes: [] }));
        }
        return;
      }
      next();
    });
  };
  return { name: 'murmur-local', configureServer: serve, configurePreviewServer: serve };
}

export default defineConfig({
  plugins: [react(), murmurLocal()],
  build: { outDir: 'dist' },
});
