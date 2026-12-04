import { defineConfig } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createScoreService } from './api/src/scores.js';

export default defineConfig({
  plugins: [{
    name: 'local-score-api',
    configureServer(server) {
      // Only the development server uses a local file; Azure uses Table Storage.
      const store = {
        async get() {
          try {
            return JSON.parse(await readFile('.local-data/record.json', 'utf8')).best as number;
          } catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return 0;
            throw error;
          }
        },
        async max(score: number) {
          const best = Math.max(await this.get(), score);
          await mkdir('.local-data', { recursive: true });
          await writeFile('.local-data/record.json', JSON.stringify({ best }));
          return best;
        },
      };
      const service = createScoreService(store);
      let queue = Promise.resolve();
      server.middlewares.use('/api/scores', (req, res) => {
        let body = '';
        req.on('data', (chunk: Buffer) => {
          body += chunk.toString();
          if (body.length > 1024) req.destroy();
        });
        req.on('end', () => {
          queue = queue.then(async () => {
            let payload: unknown;
            try { payload = body ? JSON.parse(body) : undefined; }
            catch { res.statusCode = 400; res.end('Invalid JSON'); return; }
            try {
              const result = await service(req.method ?? 'GET', payload);
              res.statusCode = result.status;
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Cache-Control', 'no-store');
              res.end(JSON.stringify(result.body));
            } catch (error) {
              server.config.logger.error(`Local score storage failed: ${String(error)}`);
              res.statusCode = 503;
              res.end(JSON.stringify({ error: 'Record storage is temporarily unavailable.' }));
            }
          });
        });
      });
    },
  }],
  server: { host: '127.0.0.1' },
  build: { target: 'es2022' },
});
