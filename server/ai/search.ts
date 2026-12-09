import { cacheSample } from '../observability/instrument.ts';
import { createHash } from 'node:crypto';
import type { Redis } from '@upstash/redis';
import { embed, embeddingModel, cosineSimilarity } from './gemini.ts';
import { sources } from './knowledge.ts';

function words(text: string) {
  return new Set(
    text
      .toLowerCase()
      .match(/[a-z0-9][a-z0-9.+#-]*/g)
      ?.filter(
        (word) =>
          word.length > 1 &&
          !['the', 'and', 'for', 'with', 'about', 'his', 'does', 'what'].includes(word)
      ) ?? []
  );
}

export function lexicalScore(query: string, text: string) {
  const terms = words(query);
  const index = words(text);
  return terms.size ? [...terms].filter((term) => index.has(term)).length / terms.size : 0;
}

export function rankSearch(query: string, scores?: number[]) {
  const unique = new Set<string>();
  return sources
    .map((source, index) => {
      const overlap = lexicalScore(query, source.text + ' ' + source.title);
      const semantic = scores?.[index] ?? 0;
      return { source, score: semantic + overlap * 0.2, relevant: overlap > 0 || semantic >= 0.55 };
    })
    .filter(({ relevant }) => relevant)
    .sort((a, b) => b.score - a.score)
    .filter(({ source }) => {
      if (unique.has(source.title)) return false;
      unique.add(source.title);
      return true;
    })
    .slice(0, 5)
    .map(({ source: { id, title, href, text } }) => {
      const lines = text.split('\n').filter(Boolean);
      const excerpt =
        [...lines].sort((a, b) => lexicalScore(query, b) - lexicalScore(query, a))[0] ?? text;
      return { id, title, href, excerpt: excerpt.slice(0, 420) };
    });
}

export async function search(query: string, redis: Redis, signal: AbortSignal) {
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([embeddingModel(), sources]))
    .digest('hex');
  const key = 'portfolio:retrieval-v3:' + fingerprint;
  const cached = await redis.get<number[][]>(key).catch(() => null);
  const cacheHit =
    Array.isArray(cached) &&
    cached.length === sources.length &&
    cached.every(
      (vector) => Array.isArray(vector) && vector.length === 256 && vector.every(Number.isFinite)
    );
  cacheSample(cacheHit);
  let vectors = cached;
  if (!cacheHit) {
    vectors = [];
    for (let i = 0; i < sources.length; i += 40) {
      const batch = sources.slice(i, i + 40).map(({ title, text }) => title + '\n' + text);
      vectors.push(...(await embed(batch, 'RETRIEVAL_DOCUMENT', signal)));
    }
    await redis.set(key, vectors, { ex: 604800 }).catch(() => {});
  }
  const [vector] = await embed([query], 'RETRIEVAL_QUERY', signal);
  return rankSearch(
    query,
    vectors.map((item) => cosineSimilarity(vector, item))
  );
}
