import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

function localAI(): Plugin {
  return {
    name: 'portfolio-local-ai',
    apply: 'serve',
    configureServer(server) {
      const keys = [
        'GEMINI_API_KEY',
        'GEMINI_MODEL',
        'GEMINI_EMBEDDING_MODEL',
        'UPSTASH_REDIS_REST_URL',
        'UPSTASH_REDIS_REST_TOKEN',
      ];
      const env = loadEnv(server.config.mode, server.config.envDir, keys);
      for (const key of keys) {
        if (env[key] !== undefined) process.env[key] ??= env[key];
      }

      server.middlewares.use('/api/ai', async (incoming, outgoing) => {
        if (incoming.method !== 'POST') {
          outgoing.writeHead(405, { Allow: 'POST' }).end();
          return;
        }

        const abort = new AbortController();
        outgoing.once('close', () => {
          if (!outgoing.writableFinished) abort.abort();
        });

        try {
          const { POST } = await import('./api/ai.ts');
          const request = new Request('http://localhost/api/ai', {
            method: 'POST',
            headers: incoming.headers as Record<string, string>,
            body: Readable.toWeb(incoming) as ReadableStream<Uint8Array>,
            duplex: 'half',
            signal: abort.signal,
          });
          const response = await POST(request);
          if (abort.signal.aborted) {
            await response.body?.cancel();
            return;
          }

          outgoing.writeHead(response.status, Object.fromEntries(response.headers));
          if (response.body) {
            await pipeline(
              Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>),
              outgoing,
              { signal: abort.signal }
            );
          } else {
            outgoing.end();
          }
        } catch {
          if (abort.signal.aborted || outgoing.destroyed) return;
          if (outgoing.headersSent) {
            outgoing.destroy();
          } else {
            outgoing.writeHead(503, { 'Content-Type': 'application/json' });
            outgoing.end(JSON.stringify({ error: 'The local AI API failed to start.' }));
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localAI()],
  build: {
    rollupOptions: {
      input: {
        portfolio: fileURLToPath(new URL('./index.html', import.meta.url)),
        analytics: fileURLToPath(new URL('./analytics-entry.html', import.meta.url)),
      },
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/prosemirror-')) return 'editor-engine';
        },
      },
    },
  },
});
