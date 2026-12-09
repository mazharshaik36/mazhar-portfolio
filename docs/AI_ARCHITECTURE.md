# AI portfolio architecture

The Vite portfolio loads the AI workspace when a visitor opens it. The workspace sends requests to the Node.js Vercel function at `/api/ai`. Public portfolio data supplies the evidence for all three modes.

| Mode              | Upstream work                                                                                               | Response                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Career Assistant  | One Gemini streaming generation call with the question, up to three recent exchanges and portfolio evidence | Newline-delimited JSON deltas, followed by validated citation links or an error event                                        |
| Role Fit Analyzer | One schema-constrained Gemini generation call                                                               | A recruiter summary, up to 24 assessed requirements, validated evidence links and separately calculated employment durations |
| Semantic Search   | One query embedding call on a cache hit. A cache miss also embeds the corpus in batches.                    | Up to five ranked excerpts with portfolio links. Keyword matching is available when embedding calls fail.                    |

## Evidence and experience

The public evidence index removes contact fields and splits long entries on paragraph or word boundaries. Search uses retrieval-specific Gemini embeddings, cosine similarity and term overlap. Redis caches corpus vectors for seven days under a versioned key derived from the effective model and serialized evidence. Changes to either produce a new key. Search never calls text generation. The similarity threshold is a heuristic, and relevance can vary with the query.

Role fit accepts up to 16,000 characters. Requirements are marked demonstrated, partial or not evidenced. A match without a recognized source ID is downgraded. The server counts distinct calendar months per category using the start and end months in the public employment records. The endpoints of each range are inclusive and overlap counts once within each category. Total professional experience includes documented technical support roles. The three software engineering roles explicitly document backend work. Technical leadership is documented at Allen Digital, but its start and end dates are unavailable, so the leadership duration is omitted. The existing portfolio headline is an independently authored rounded figure.

## Security, privacy and usage

- The API requires JSON, caps request bodies at 64 KiB and validates text lengths and conversation turn order. AI operations have a 25-second timeout. The Vercel function opts in to cancellation and forwards cancellation to Gemini where supported. Cancelling after a provider receives a request may still consume quota.
- Upstash applies sliding limits of four accepted requests per minute per client and 30 per day across all clients. A missing client IP shares an anonymous bucket. Rate limit Redis failures stop Gemini calls. All modes can return labeled portfolio keyword matches when an app or provider usage limit is reached. Ask AI and Role Fit explain when generation is unavailable. Search also falls back when Redis or the embedding provider fails. Cache failures can make search recompute vectors. The application performs no automatic Gemini retries.
- Credentials stay in the server runtime. Logs contain error events, request IDs and status codes. Responses use `Cache-Control: no-store`. Chat history is held in browser memory and only the most recent three completed exchanges are sent with a follow-up.
- Gemini receives user input, the public evidence used for generation and recent chat turns where applicable. The model is instructed to treat all of them as data. Exact evidence IDs resolve to portfolio links. If the model omits verified citations, the workspace says so and can show separately labeled, keyword-matched portfolio entries. The workspace strips evidence IDs from streamed, displayed and copied answers. Clickable evidence links appear below each answer. Answer Markdown skips raw HTML and images. These controls reduce exposure but model judgments and generated claims still require verification.
- Operating usage depends on request volume, model and input size. Each regular request uses one generation or query-embedding call. Cold search also embeds the corpus, and simultaneous cold requests may duplicate that work. Gemini, Upstash and Vercel apply their own quotas and plan terms. The implementation does not provision paid services. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Upstash Redis pricing](https://upstash.com/pricing/redis) · [Vercel limits](https://vercel.com/docs/limits)

## Deployment and verification

Use the Vercel Vite preset and Node.js 24. The production build command is `npm run build` and the output directory is `dist`. Set `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in each Vercel environment that serves the workspace. Optional `GEMINI_MODEL` overrides text generation. Optional `GEMINI_EMBEDDING_MODEL` must support batch embedding, retrieval task types and 256 output dimensions. The defaults are documented in `.env.example`. Give Preview a separate Redis database when its quota should be isolated from Production. Local credentials belong in ignored `.env.local`.

```sh
npm ci
npm run lint
npm test
npm run build
npm run test:e2e
```

The Playwright suite uses Chrome and runs against the production bundle with deterministic API responses. The API suite mocks both external services. To exercise the real Vercel function locally, use `npx vercel dev`. Use `node --env-file=.env.local tests/live.mjs` for one live chat smoke check against configured providers. Append `fit` for one structured assessment call or `embedding` for one retrieval query embedding without warming the corpus cache. The script reports success or failure without displaying model output or credentials.
