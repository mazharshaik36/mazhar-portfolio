import assert from 'node:assert/strict';
import { POST } from '../api/ai.ts';
import { readFrames } from '../shared/ai.ts';
import { embed } from '../server/ai/gemini.ts';

async function smoke(mode) {
  if (mode === 'embedding') {
    const [vector] = await embed(
      ['Apache Kafka backend engineering'],
      'RETRIEVAL_QUERY',
      AbortSignal.timeout(12000)
    );
    assert.equal(vector.length, 256);
    console.log('Live retrieval query embedding passed.');
    return;
  }
  const response = await POST(
    new Request('http://localhost/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode,
        query:
          mode === 'fit'
            ? 'Backend engineer with Apache Kafka and Rust experience.'
            : 'Which documented project used Apache Kafka? Cite the portfolio.',
      }),
    })
  );
  assert.equal(response.status, 200);
  if (mode === 'fit') {
    const { assessment, sources } = await response.json();
    assert.ok(
      assessment?.requirements.some(
        ({ requirement, status }) => /kafka/i.test(requirement) && status === 'demonstrated'
      )
    );
    assert.ok(
      assessment?.requirements.some(
        ({ requirement, status }) => /rust/i.test(requirement) && status === 'not evidenced'
      )
    );
    assert.ok(sources?.length, 'No portfolio citations returned');
    console.log('Live structured role assessment passed.');
    return;
  }
  let answer = '';
  let sources;
  for await (const frame of readFrames(response.body, '\n')) {
    const event = JSON.parse(frame);
    assert.ok(!event.error, event.error);
    answer += event.delta || '';
    if (event.sources) sources = event.sources;
  }
  assert.ok(/Kafka/i.test(answer), 'The answer did not mention Kafka');
  assert.ok(sources?.length, 'No portfolio citations returned');
  console.log('Live chat stream and citations passed.');
}

try {
  const mode = process.argv[2] ?? 'chat';
  assert.ok(['chat', 'fit', 'embedding'].includes(mode));
  await smoke(mode);
} catch (error) {
  console.error(
    `Live integration failed: ${error instanceof Error ? error.message : 'unknown error'}`
  );
  process.exitCode = 1;
}
