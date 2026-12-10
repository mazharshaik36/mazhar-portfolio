import { careerAiDailyLimit } from '../../shared/operations.ts';
import { cacheSample } from '../observability/instrument.ts';
import { createHash } from 'node:crypto';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { z } from 'zod';
import { matchAxes } from '../../shared/career.ts';
import type { MatchItem, MatchResult } from '../../shared/career.ts';
import { durations } from '../ai/experience.ts';
import { generateStructured } from '../ai/gemini.ts';
import { sourceLinks, sources } from '../ai/knowledge.ts';
import { CareerError } from './application.ts';
import type { CareerStore } from './store.ts';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const evidenceVersion = hash(JSON.stringify({ policy: 1, sources, durations })).slice(0, 16);
const skillGroups = [
  ['Leadership', ['Mentoring', 'Technical leadership', 'People management', 'Code review']],
  ['Backend architecture', ['REST', 'System design', 'API design', 'GraphQL', 'gRPC']],
  [
    'Node.js and TypeScript',
    ['Node.js', 'TypeScript', 'JavaScript', 'NestJS', 'Express', 'Python', 'Java', 'Go'],
  ],
  ['Microservices', ['Microservices', 'Distributed systems', 'Service mesh']],
  ['Event-driven architecture', ['Event-driven', 'Kafka', 'RabbitMQ', 'Event sourcing', 'SQS']],
  [
    'Cloud and DevOps',
    ['AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Jenkins', 'CI/CD'],
  ],
  ['Databases', ['PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'DynamoDB', 'SQL', 'Elasticsearch']],
  ['AI engineering', ['Gemini', 'LLM', 'RAG', 'OpenAI', 'Embeddings', 'PyTorch', 'TensorFlow']],
  ['Experience requirements', []],
] as const satisfies readonly (readonly [(typeof matchAxes)[number], readonly string[]])[];
const escapes = /[.*+?^${}()|[\]\\]/g;
const exact = (text: string) =>
  new RegExp('(?<![\\w])' + text.replace(escapes, '\\$&') + '(?![\\w])', text === 'Go' ? '' : 'i');
const providerSchema = z.strictObject({
  preferred: z.array(z.string().max(42)).max(26),
  evidence: z
    .array(
      z.strictObject({
        requirement: z.string().max(42),
        sources: z.array(z.string().max(70)).max(3),
      })
    )
    .max(40),
});

export function cleanJobDescription(value: string, privateValues: string[] = []) {
  let text = value.normalize('NFKC');
  for (const secret of privateValues) {
    if (secret.trim().length >= 2)
      text = text.replaceAll(new RegExp(secret.trim().replace(escapes, '\\$&'), 'gi'), '[omitted]');
  }
  return text
    .replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[omitted]')
    .replace(/(?:\+?\d[\s().-]?){8,15}\d/g, '[omitted]')
    .replace(
      /^.*\b(?:recruiter name|recruiter contact|hiring contact|contact person|contact details|email address|phone number)\b.*$/gim,
      ''
    )
    .trim();
}

function requirementPlan(description: string) {
  const skills = skillGroups
    .flatMap(([axis, terms]) =>
      terms.flatMap((term) => {
        const matcher = exact(term);
        const match = matcher.exec(description);
        if (!match) return [];
        const context = description
          .slice(0, match.index)
          .split('\n')
          .slice(-3)
          .join(' ')
          .slice(-160);
        const preferred = /\b(preferred|nice.to.have|bonus|desirable)\b/i.test(context);
        const evidence = sources.filter((row) => matcher.test(row.text)).map((row) => row.id);
        return [{ axis, term, preferred, evidence }];
      })
    )
    .slice(0, 38);
  return skills;
}

type Requirement = ReturnType<typeof requirementPlan>[number];

export function validatedSelection(raw: unknown, skills: Requirement[]) {
  const result = providerSchema.parse(raw);
  const byTerm = new Map(skills.map((entry) => [entry.term as string, entry]));
  const terms = new Set<string>();
  for (const item of result.evidence) {
    const known = byTerm.get(item.requirement);
    if (
      !known ||
      terms.has(item.requirement) ||
      new Set(item.sources).size !== item.sources.length ||
      item.sources.some((source) => !known.evidence.includes(source))
    )
      throw new Error('Invalid evidence selection');
    terms.add(item.requirement);
  }
  if (result.preferred.some((term) => !byTerm.has(term)))
    throw new Error('Invalid preferred requirement');
  return result;
}

export function buildMatch(
  description: string,
  selected?: z.output<typeof providerSchema>
): MatchResult {
  const plan = requirementPlan(description);
  const preferredTerms = new Set(selected?.preferred ?? []);
  const choices = new Map(selected?.evidence.map((row) => [row.requirement, row.sources]));
  const groups: Pick<MatchResult, 'required' | 'preferred'> = { required: [], preferred: [] };
  for (const item of plan) {
    const evidence = choices.get(item.term)?.length
      ? choices.get(item.term)!
      : item.evidence.slice(0, 2);
    groups[item.preferred || preferredTerms.has(item.term) ? 'preferred' : 'required'].push({
      requirement: item.term,
      alignment: evidence.length ? 'Demonstrated' : 'Missing evidence',
      evidence,
    });
  }
  const axes: MatchItem[] = matchAxes.map((axis) => {
    const related = plan.filter((item) => item.axis === axis);
    const verified = [...new Set(related.flatMap((item) => item.evidence.slice(0, 1)))].slice(0, 3);
    return {
      requirement: axis,
      alignment: verified.length ? 'Transferable' : 'Missing evidence',
      evidence: verified,
    };
  });
  const experience =
    /\b(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?(?:professional\s+|backend\s+|software engineering\s+)?experience\b/i.exec(
      description
    );
  const verifiedMonths = durations.find((value) => value.label === 'Software engineering')?.months;
  if (experience && verifiedMonths != null) {
    const backend = /backend/i.test(experience[0]);
    const professional = /professional/i.test(experience[0]);
    const scope = backend
      ? 'Backend engineering'
      : professional
        ? 'Total professional'
        : 'Software engineering';
    const months = durations.find((row) => row.label === scope)?.months;
    if (months != null) {
      axes[axes.length - 1] = {
        requirement: `Experience requirements · ${months} documented ${scope.toLowerCase()} calendar months · ${experience[1]} years listed`,
        alignment: months >= Number(experience[1]) * 12 ? 'Transferable' : 'Explicit gap',
        evidence: sources
          .filter((item) => item.id.startsWith('experience-'))
          .slice(0, 3)
          .map((item) => item.id),
      };
    }
  }
  const weighted = [
    ...groups.required.map((item) => ({ ...item, weight: 2 })),
    ...groups.preferred.map((item) => ({ ...item, weight: 1 })),
  ];
  const weight = weighted.reduce((total, item) => total + item.weight, 0);
  const demonstrated = weighted.filter((item) => item.evidence.length);
  const score = weight
    ? Math.round((10 * demonstrated.reduce((total, item) => total + item.weight, 0)) / weight) * 10
    : null;
  const gaps = weighted.filter((item) => !item.evidence.length).slice(0, 5);
  const strengths = demonstrated.slice(0, 6);
  return {
    ...groups,
    score,
    axes,
    method: selected ? 'Gemini with evidence validation' : 'Rule-based fallback',
    questions: strengths.map(
      (item) =>
        `Which documented ${item.requirement} decisions would you explain, and what trade-offs did you consider?`
    ),
    priorities: [
      ...gaps.map(
        (item) =>
          `Identify verifiable evidence for ${item.requirement} or prepare to explain the gap.`
      ),
      'Prepare examples that separate personal contributions from team outcomes.',
    ],
    resume: strengths.map(
      (item) => `Emphasize the documented ${item.requirement} work and its scope.`
    ),
    strategy: [
      'Confirm mandatory requirements before tailoring the application.',
      'Choose resume examples from the cited evidence and review them against the original posting.',
    ],
    uncertainties: [
      'Only recognized terms present in the posting enter the score. Verify omitted and ambiguous requirements against the posting.',
      'Evidence of a skill alone does not establish the seniority, depth, duration or production scope the position needs.',
    ],
  };
}

export type MatchProvider = (input: unknown, signal: AbortSignal) => Promise<unknown>;
export const geminiMatch: MatchProvider = (input, signal) => {
  const schema = z.toJSONSchema(providerSchema);
  delete schema.$schema;
  return generateStructured(
    'Select prior evidence for enumerated job skills. Return only listed requirement labels and their allowed source IDs. In preferred, select terms explicitly described as optional or preferred. Omit ambiguous cases. Never include private details or prose.',
    input,
    schema,
    signal
  );
};

export function providerBudget(signal: AbortSignal) {
  const quota = new Ratelimit({
    redis: Redis.fromEnv({ signal, retry: false }),
    limiter: Ratelimit.slidingWindow(30, '1 d'),
    prefix: 'portfolio-ai-global-v2',
    timeout: 0,
  });
  return quota.limit('global').then((result) => result.success);
}

export async function createMatch(
  store: CareerStore,
  title: string,
  text: string,
  regenerate: boolean,
  now: number,
  signal: AbortSignal,
  provider?: MatchProvider,
  allowProvider?: () => Promise<boolean>
) {
  const model = provider ? process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite' : 'rules';
  const digest = hash([evidenceVersion, model, text].join('\0'));
  const cached = await store.cached(digest);
  if (!regenerate) cacheSample(Boolean(cached), 'career-cache-lookup');
  if (cached && !regenerate) return { assessment: { ...cached, title }, cached: true };
  if (!(await store.allow('draft', 16, 86400)))
    throw new CareerError(
      429,
      'The daily assessment generation limit has been reached. Saved assessments remain available.'
    );
  if (!(await store.acquire(digest))) {
    if (cached) return { assessment: { ...cached, title }, cached: true };
    throw new CareerError(409, 'A match for this description is in progress. Try again shortly.');
  }
  const skills = requirementPlan(text);
  let selected: z.output<typeof providerSchema> | undefined;
  if (provider && skills.length && (await store.allow('ai', careerAiDailyLimit, 86400))) {
    try {
      if (await allowProvider?.()) {
        const raw = await provider(
          {
            skills: skills.map(({ term, evidence, preferred }) => ({
              term,
              preferred,
              evidence: evidence.slice(0, 4),
            })),
            evidence: sources.filter((row) =>
              skills.some((skill) => skill.evidence.slice(0, 4).includes(row.id))
            ),
          },
          AbortSignal.any([signal, AbortSignal.timeout(11_000)])
        );
        selected = validatedSelection(
          raw,
          skills.map((skill) => ({ ...skill, evidence: skill.evidence.slice(0, 4) }))
        );
      }
    } catch {
      // No provider response, job text or raw errors are passed to the browser or logs.
    }
  }
  const result = buildMatch(text, selected);
  const assessment = {
    id: crypto.randomUUID(),
    revision: 0,
    title,
    score: result.score,
    method: result.method,
    createdAt: now,
    evidenceVersion,
    model,
    result,
    hash: digest,
  };
  // Generated drafts can only be saved by presenting this random draft ID. The Redis cache contains
  // one copy of its result and never stores the target description.
  await store.cache({ ...assessment, title: '' });
  return { assessment, cached: false };
}

export const matchEvidence = sourceLinks(sources);
