export const interval = 300_000;
export const production = 'https://mazhar-portfolio-gamma.vercel.app';
const targets = [
  ['frontend', '/'],
  ['public-health', '/api/health'],
];

export function monitorHeaders(secret, { provider, event, id }) {
  if (!/^[a-f\d]{64}$/i.test(secret ?? ''))
    throw new Error('Configure the monitor credential before scheduling.');
  return {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + secret,
    'X-Portfolio-Monitor-Provider': provider,
    'X-Portfolio-Monitor-Trigger': event,
    ...(id && { 'X-Portfolio-Monitor-Run': id }),
  };
}

export function nodeExecution(env) {
  if (
    env.GITHUB_ACTIONS === 'true' &&
    /^\d{1,16}$/.test(env.GITHUB_RUN_ID ?? '') &&
    /^\d{1,5}$/.test(env.GITHUB_RUN_ATTEMPT ?? '')
  ) {
    return {
      provider: 'github',
      event:
        env.GITHUB_EVENT_NAME === 'schedule' && env.GITHUB_RUN_ATTEMPT === '1'
          ? 'schedule'
          : 'manual',
      id: env.GITHUB_RUN_ID + '.' + env.GITHUB_RUN_ATTEMPT,
    };
  }
  return { provider: 'local', event: 'manual', id: null };
}

export async function probeProduction(send = fetch) {
  // Use one observation start for both probes, including when execution straddles a slot boundary.
  const at = Date.now();
  return Promise.all(
    targets.map(async ([target, path]) => {
      const started = performance.now();
      let ok = false;
      try {
        const response = await send(production + path, {
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
          headers: { 'Sec-GPC': '1' },
        });
        if (target === 'frontend') {
          ok = response.ok && response.headers.get('content-type')?.includes('text/html') === true;
          await response.body?.cancel();
        } else if (response.ok) {
          ok = (await response.json()).status === 'ok';
        } else {
          await response.body?.cancel();
        }
      } catch {
        // A failed request is an observed check.
      }
      return { target, at, ok, duration: Math.round(performance.now() - started) };
    })
  );
}

export async function submitObservations(checks, headers, send = fetch) {
  const response = await send(production + '/api/health?action=report', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(25_000),
    headers,
    body: JSON.stringify({ checks }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('The monitor could not submit its pending checks.');
  }
  const result = await response.json();
  if (result.accepted !== true) throw new Error('The monitor report was not accepted.');
  return result;
}

export function reportReceipt(result) {
  const receipt = result.receipt;
  if (
    !receipt ||
    !Number.isSafeInteger(receipt.observedAt) ||
    !Number.isSafeInteger(receipt.evaluatedAt) ||
    !Number.isSafeInteger(result.evaluationRevision)
  )
    return;
  console.log(
    JSON.stringify({
      observedAt: new Date(receipt.observedAt).toISOString(),
      evaluatedAt: new Date(receipt.evaluatedAt).toISOString(),
      checks: result.inserted,
      healthy: receipt.healthy === true,
      evaluationRevision: result.evaluationRevision,
      duplicate: result.duplicate === true,
    })
  );
}
