import { z } from 'zod';
import { readFrames } from '../../shared/ai.ts';

export class GeminiError extends Error {
  readonly status: number;
  constructor(status: number) {
    super('Gemini request failed');
    this.status = status;
  }
}

async function request(model: string, action: string, body: unknown, signal: AbortSignal) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${action}`,
    {
      method: 'POST',
      headers: {
        'x-goog-api-key': process.env.GEMINI_API_KEY || '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    }
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new GeminiError(response.status);
  }
  return response;
}

const candidateSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
      })
    )
    .optional(),
});

function extract(data: unknown) {
  const first = candidateSchema.parse(data).candidates?.[0];
  if (first?.finishReason && first.finishReason !== 'STOP')
    throw new Error('Incomplete model response');
  return (
    first?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('') ?? ''
  );
}

function generationBody(system: string, input: unknown, config: object) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: { temperature: 0.2, ...config },
  };
}

const generationModel = () => process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
export const embeddingModel = () => process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';

export async function* streamAnswer(system: string, input: unknown, signal: AbortSignal) {
  const response = await request(
    generationModel(),
    'streamGenerateContent?alt=sse',
    generationBody(system, input, { maxOutputTokens: 1400 }),
    signal
  );
  if (!response.body) throw new Error('Missing Gemini stream');
  for await (const line of readFrames(response.body, '\n')) {
    if (!line.startsWith('data:')) continue;
    const delta = extract(JSON.parse(line.slice(5)));
    if (delta) yield delta;
  }
}

export async function generateStructured(
  system: string,
  input: unknown,
  responseJsonSchema: object,
  signal: AbortSignal
) {
  const response = await request(
    generationModel(),
    'generateContent',
    generationBody(system, input, {
      responseMimeType: 'application/json',
      responseJsonSchema,
      maxOutputTokens: 4096,
    }),
    signal
  );
  return JSON.parse(extract(await response.json())) as unknown;
}

export async function embed(
  texts: string[],
  taskType: 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT',
  signal: AbortSignal
) {
  const model = embeddingModel();
  const response = await request(
    model,
    'batchEmbedContents',
    {
      requests: texts.map((text) => ({
        model: `models/${model}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: 256,
      })),
    },
    signal
  );
  const { embeddings } = z
    .object({ embeddings: z.array(z.object({ values: z.array(z.number()).length(256) })) })
    .parse(await response.json());
  if (embeddings.length !== texts.length) throw new Error('Embedding count mismatch');
  return embeddings.map((item) => item.values);
}

export function cosineSimilarity(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return 0;
  const norm = Math.hypot(...a) * Math.hypot(...b);
  return norm ? a.reduce((s, x, i) => s + x * b[i], 0) / norm : 0;
}
