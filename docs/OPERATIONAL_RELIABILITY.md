# Portfolio Intelligence 4.1 operational reliability

## Scheduler evidence

GitHub Actions remains the sole recurring provider. The public `main` workflow is active with `2-57/5 * * * *` UTC, a two-minute job deadline and one concurrent job. Its GitHub-hosted standard runner is free for this public repository. The workflow schedule and guard are unchanged.

| Evidence                               | Result                                                                                                                                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Genuine unattended run                 | GitHub `48482478598`, first attempt, event `schedule`, started 10 December 2026 at 11:19:29 IST                                                                                                                                     |
| Probe and submission step              | Job `148933213919` succeeded. Runner logged successful submission at 11:19:45 IST.                                                                                                                                                  |
| Matching production Redis observations | Frontend succeeded at 11:19:42.783 IST and public health succeeded at 11:19:42.865 IST. Both were read from the corresponding Redis slot.                                                                                           |
| Incident evaluation                    | The successful response followed incident evaluation in the production handler. The subsequent scoped Redis read returned incident-state revision 8. That snapshot cannot isolate the number of increments attributable to the run. |
| Regular cadence                        | One successful scheduled execution appeared during pre-release verification. Later expected executions did not appear in workflow history. The three-consecutive-run target remains unverified.                                     |
| Earlier manual result                  | `48332889961`, 9 December 2026 at 20:40:13 IST. Manual execution is tracked separately.                                                                                                                                             |

One scheduled success establishes that the cron, repository guard, runner and authenticated report endpoint can work. For missing slots, GitHub recorded no workflow run to inspect. The remaining gap is upstream of job execution. The Actions status feed reported Operational during investigation. GitHub documents that scheduled jobs can be delayed or dropped, and provides no repository-level dropped-event reason for these slots. [Workflow history](https://github.com/mazharshaik36/mazhar-portfolio/actions/workflows/portfolio-health.yml) · [Verified scheduled run](https://github.com/mazharshaik36/mazhar-portfolio/actions/runs/48482478598) · [GitHub scheduling documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) · [GitHub status](https://www.githubstatus.com/)

The authenticated report records the latest verified source-declared scheduling receipt alongside existing alert settings and returns accepted observation timestamps and the incident evaluation revision to the authenticated runner. GitHub supplies a run ID and attempt. Operator reruns are classified as manual. Existing runners without a run ID can still submit checks. The job log and GitHub event history corroborate the trigger declaration. The earlier 4.0 run predates receipts and is documented above. Receipt history in System Health starts with 4.1. Missing observations still become Unknown. A declared schedule from the inactive provider is rejected.

## Standby Cloudflare fallback

The Worker and Wrangler configuration are in `scripts/cloudflare-monitor/`. The checked-in configuration has no triggers, public worker URL or preview URL. The Worker reuses the Node runner’s frontend and public liveness probes, fixed destination, authorization and report validation. It makes three requests in a normal invocation. Networking is time-bounded and delayed cron events outside a 60-second window are rejected. Redis admits only one overlapping fallback report for 30 seconds. Redis check slots, revision guards and Telegram claims suppress duplicate side effects. A departing cron run and its requests finish within a normal five-minute interval.

Workers Free publishes 100,000 requests per day, 50 subrequests per invocation and a 10 ms CPU limit per free Cron Trigger. The candidate projects 288 invocations and 864 subrequests per day, or 8,928 invocations and 26,784 subrequests in a 31-day month. Wrangler 4.172.1 built the standby Worker in dry-run mode and the local Worker contract passed. Hosted CPU and Cloudflare production execution remain unverified. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Cron configuration](https://developers.cloudflare.com/workers/configuration/cron-triggers/)

A cutover requires authorization to a confirmed Workers Free account through `wrangler login` or scoped Cloudflare account access. Use `wrangler secret put OBSERVABILITY_MONITOR_SECRET` to enter the monitor credential securely in that account. Existing production secret stores redact the value. Use the owner’s secure copy or coordinate a credential rotation if the value is unavailable.

1. Keep the Cloudflare recurring trigger empty. Run Wrangler dry-run and verify one controlled manual Worker execution against the real endpoint using the secure credential. Validate both probes, Redis observations, and the incident revision. Use the scheduled test facility with a test cron different from the live expression so the report classifies as manual. A manual test establishes transport and acceptance.
2. Remove GitHub’s `schedule` from `.github/workflows/portfolio-health.yml` on `main` and retain manual dispatch. Verify the remote workflow and wait for any in-flight GitHub schedule run to finish. Set `OBSERVABILITY_SCHEDULER_PROVIDER=cloudflare` in Vercel production and verify the deployment. The report endpoint will accept only this provider for recurring submissions.
3. Activate the one Cloudflare cron `2-57/5 * * * *`. Account for propagation time. Verify three consecutive unattended runs from the Cloudflare dashboard, production receipts and matching Redis slots. Check the runtime CPU and both provider account quotas before keeping the change.
4. To roll back, clear the Cloudflare trigger and verify propagation and the last execution have completed. Restore the Vercel scheduler provider to `github` or remove the variable and redeploy. Restore the existing GitHub cron on `main`. Verify only one provider has a recurring schedule and compare fresh check slots.

## Redis and resource budget

The isolated monitor benchmark uses two retained metric hours, paired healthy probes, disabled Career delivery and a configured but empty incident alert queue. It captures client commands and actual Upstash SDK transport calls. The 4.0 sequence writes the two probes individually, evaluates incidents, checks the operational delivery queue and reads Career settings independently. 4.1 batches the probes, skips empty operational queue work, and includes the Career eligibility marker in the existing state MGET.

| Steady-state path                                                       | 4.0 commands / trips | 4.1 commands / trips |
| ----------------------------------------------------------------------- | -------------------: | -------------------: |
| Monitor fixture with disabled Career alerts and empty operational queue |              11 / 10 |                7 / 6 |
| Separate disabled Career settings lookup included above                 |                1 / 1 |                0 / 0 |
| Uncached analytics report                                               |              94 / 11 |              94 / 11 |
| Career Overview, including authentication                               |           5 commands |           5 commands |

A first pass on an existing database initializes the marker with one Lua invocation, reading the persisted owner setting. A settings save updates the marker and owner preferences atomically. Opt-in applies at the next eligible monitor report, normally within five minutes when the scheduler runs. Opt-out blocks future claims after it succeeds. An already-started delivery holds a short lease and the disable operation asks the owner to retry rather than reporting an opt-out before the in-flight attempt settles. Manual processing continues to check the authoritative owner settings. Reminders and separate System Health alerts keep their existing records. On a temporary 4.0 rollback, re-save Career settings after returning to 4.1 if they changed on 4.0 so the eligibility marker reflects the older write.

| Cadence    | Monitor runs in 31 days | Avoided standalone disabled reads | Estimated total client commands avoided with empty operational queue |
| ---------- | ----------------------: | --------------------------------: | -------------------------------------------------------------------: |
| 5 minutes  |                   8,928 |                             8,928 |                                                               35,712 |
| 15 minutes |                   2,976 |                             2,976 |                                                               11,904 |
| 30 minutes |                   1,488 |                             1,488 |                                                                5,952 |

These are client command projections. A real incident, a due Career notification, retention boundaries and retries can change costs. Lua internal operations and account-wide provider usage were not measured. The existing analytics full scan still needs chronological ranges from separate sorted-set day keys. An MGET would read string values rather than sorted-set ranges. Moving the commands into Lua would add coupling and hide work without proving billing savings. The report query, retention and authentication are therefore preserved. Application tracking retains its bounded indexes, and AI reuses the existing provider budget and content cache.

The **Resource Budget** panel loads within System Health’s Resource Usage view. Existing aggregates supply observed Vercel requests and wall time, Redis transport, Gemini generation and failures, and recorded checks. Career cache observations reuse existing trace aggregation. Retained Telegram history and scoped Career counters show application-side usage. Operation-cost and storage estimates are labeled. Account-wide consumption and remaining provider quota remain Unknown. The 70%, 85% and 95% thresholds apply to the measured three-reservation Career Gemini application window. The existing limiter serves rules once that budget is exhausted. The five-attempt Career Telegram maximum and anonymous campaign summary budget remain intact.

The existing Vercel Hobby, Upstash Free, Gemini Free, Telegram and public GitHub Actions infrastructure was reused without a paid plan change. No Cloudflare resources were provisioned. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Upstash Free](https://upstash.com/pricing/redis) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)

### Cost details by path

- Authentication of an existing admin request uses one Redis session lookup. The bounded application list adds a rate check and summary read, for three client commands including authentication.
- System Health buckets and check history use bounded indexed reads. Resource Budget adds an existing state snapshot and Career AI quota read while its view is open. It reads existing Career delivery history only when the Career worker is enabled.
- Passive observability still writes through its existing aggregate transaction. A configured, enabled Career worker reads settings and the queue, looks up bounded due reminders, and commits only within its existing revision guard. An actual send can add confirmation reads and writes. Cache hits bypass Gemini generation and do not create an additional accounting write.
- Storage and transfer depend on records, retry rates and retention. The existing serialized Career ceiling is estimated near 25 MB plus Redis overhead. Provider-wide storage, volume and charges are Unknown.

## Verification scope

Production probes and Redis checks are real. Mutation-heavy tests use a disposable Redis instance, browser fixtures, and stubbed providers. The matching scheduled production run occurred on 4.0 while Career notifications were disabled. The existing operations bot had previously delivered its authorized test. No production Telegram test or Gemini assessment was requested for 4.1, and no owner data was fabricated.

Authenticated production UI, live Job Match generation, and live Career Telegram delivery remain unverified without an authorized dashboard session. A concise owner check is to sign in, open Applications and Job Match, open System Health’s Resource Usage and Alerting, compare the observed timestamps with the workflow history, and sign out. An optional live assessment or Career delivery check requires explicit authorization and uses the existing private flows.
