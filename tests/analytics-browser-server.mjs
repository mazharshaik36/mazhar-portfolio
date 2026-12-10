import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { preview } from 'vite';
import { analyticsHandler, dashboardShell } from '../server/analytics/http.ts';
import { activity, fixtureConfig, id, memoryStore } from './analytics-fixtures.mjs';
import { careerFixture } from './career-fixtures.mjs';
import { browserHealth } from './observability-fixtures.mjs';

const store = memoryStore({ loginLimit: 40 });
const now = Date.now();
const health = browserHealth(now);
for (let i = 1; i <= 248; i++) {
  await store.track([activity({ id: id(i), timestamp: now - i * 1000 })]);
}
const handle = analyticsHandler({
  config: { ...fixtureConfig, enabled: false },
  store: () => store,
  health: health.admin,
  career: careerFixture(),
  shell: async (expiresAt) =>
    dashboardShell(await readFile('dist/analytics-entry.html', 'utf8'), expiresAt),
});

await preview({
  preview: { host: 'localhost', port: 4173, strictPort: true },
  plugins: [
    {
      name: 'analytics-browser-fixtures',
      configurePreviewServer(server) {
        server.middlewares.use(async (incoming, outgoing, next) => {
          const url = new URL(incoming.url ?? '/', 'http://localhost:4173');
          if (!['/admin/analytics', '/api/analytics', '/api/health'].includes(url.pathname))
            return next();
          try {
            const method = incoming.method ?? 'GET';
            const request = new Request(url, {
              method,
              headers: incoming.headers,
              ...(method === 'GET' || method === 'HEAD'
                ? {}
                : { body: Readable.toWeb(incoming), duplex: 'half' }),
            });
            const response = await (url.pathname === '/api/health'
              ? health.public(request)
              : handle(request));
            outgoing.writeHead(response.status, Object.fromEntries(response.headers));
            if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
            else outgoing.end();
          } catch {
            if (!outgoing.headersSent) outgoing.writeHead(500);
            outgoing.end();
          }
        });
      },
    },
  ],
});
