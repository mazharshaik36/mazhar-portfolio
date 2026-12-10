# Production observability

Sign in to Portfolio Intelligence at `/admin/analytics` and open **System Health** under **System**. Its nine views cover the overview, API performance, dependencies, traces, error groups, incidents, deployments, resource usage and alerting. Timestamps use Asia/Kolkata (IST). Requests for a section start when the section opens. Automatic refresh is optional, runs every 30 seconds on supported views, and pauses when the page is hidden, the previous request is in flight or the list is past its first page.

## Request and dependency measurements

The shared server wrapper assigns a UUID and returns it as `X-Request-Id`. It records the normalized endpoint, HTTP method, response status, UTC receipt time, elapsed handler time, outcome, error category and available deployment metadata. It follows public AI streams through completion or cancellation and propagates cancellation to the source. Production covers analytics ingestion, administrative analytics and authentication, campaign actions, public AI and AI Insights. Health reads and writes, analytics policy and probes, and the observability store itself bypass instrumentation.

The request context links bounded spans for authentication, analytics aggregation, serialization, Redis/cache operations and existing Gemini operations. Redis and Gemini metrics show latency, failures, observed cache behavior and sanitized error categories. Gemini operations are grouped by endpoint, operation and allowlisted model. Application fallbacks are reported separately, and token totals use usage metadata actually returned by Gemini. A total may cover only the calls that returned that field. Gemini measurements are passive.

Metrics cover every recorded request. Traces sample 10% of ordinary successful requests by default and also select failures, degraded results and requests taking at least 1,000 ms. Each trace holds up to 64 spans. Redis holds at most 80 traces per UTC day, evicting the oldest summaries and their details together. During high volume or when a trace ages out, a related trace can be unavailable even when its error group remains visible. The trace waterfall uses offsets relative to request receipt.

## Reading the dashboard

| Measurement             | Interpretation                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Traffic and HTTP errors | Counts include completed records and cancellations. Requests per minute and second divide records by elapsed reporting time. HTTP 4xx and 5xx rates use all records in scope. A stream can return HTTP 200 and later record a failure or cancellation.                                                                                                                                                                          |
| Observed API success    | Successful requests divided by successful, failed and degraded requests. Expected client responses such as unauthorized access and application rate limits, and cancelled requests, are excluded. A successful fallback is recorded as degraded.                                                                                                                                                                                |
| API latency             | The average, minimum and maximum use recorded handler durations. Percentiles merge histogram counts across all relevant buckets and select the bucket containing the nearest rank. The 17 fixed boundaries range from 10 to 60,000 ms with an overflow bucket. Estimates use the bucket upper bound capped at the observed maximum, which also represents overflow. The minimum samples for p50, p95 and p99 are 5, 20 and 100. |
| Checked availability    | Successful checks divided by actual outcomes from the external runner. The frontend and public liveness each have their own series. Missing five-minute slots remain visible. The summary percentage requires at least 12 results and 80% coverage.                                                                                                                                                                             |
| Service states          | A fresh successful observation is Operational. One or two recent failures, quota pressure or an active incident can indicate Degraded. Three consecutive qualifying failures can indicate Unavailable. Missing and stale evidence is Unknown. Check observations age after 15 minutes and passive observations after an hour. Missing required configuration is shown as Not configured.                                        |
| Prior period            | The overview compares periods only when both fit within retained metrics and both meet the configured request sample floor.                                                                                                                                                                                                                                                                                                     |

The default objectives are 99.9% externally checked frontend availability, 99.5% observed API success, a non-AI API p95 of 500 ms and an AI API p95 of 5,000 ms. The availability objectives show sample counts, observed values and budget remaining or overrun when sufficient evidence exists. Budget compares the observed unsuccessful count with the period sample count multiplied by the allowed failure fraction. Latency objectives exclude expected and cancelled requests. Time-bucketed trend charts leave unsupported percentile estimates blank.

Error groups identify repeated failures by service, endpoint, operation and normalized category. They show first and last observations, occurrence count, highest severity, disposition and available trace, incident and deployment references. A new observation after acknowledgement or resolution reopens the group. Filtering and pagination run server-side over bounded data. Trace and incident requests carry a snapshot time. Error aggregates can continue to change as requests complete. CSV export uses the same admin protection and escapes cells that could be interpreted as formulas.

## Incidents and alerts

The external runner triggers incident evaluation. A missing interval cannot open or recover an incident. When configured checks go stale, the affected targets become Unknown after 15 minutes and passive API success alone cannot make the overall status Operational. During a total outage, incident evaluation and Telegram delivery depend on the portfolio report endpoint becoming reachable again. Rules evaluate the following evidence.

| Rule                                    | Evidence                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| External target failure                 | Three consecutive failed observations for the same target. Two consecutive successful observations recover the incident.                                                                                                                                                                                                                                                                |
| API failures, success objective and p95 | Each endpoint is evaluated independently across two closed UTC hours with at least 20 eligible requests per hour by default. A 5% failure rate opens a critical incident. Sustained breaches of the success or p95 objective open warnings. The p95 rule also requires the histogram sample floor. The lower-severity success alert is suppressed during a critical API failure window. |
| Redis failures                          | At least five observed operations and a failure fraction of 10% or more in each of two closed hours.                                                                                                                                                                                                                                                                                    |
| Gemini quota                            | At least three observed quota failures in each of two closed hours.                                                                                                                                                                                                                                                                                                                     |
| Frontend availability objective         | The frontend objective is breached in each of two consecutive hourly windows with at least 10 of 12 checks each. Sustained outages have their own critical rule.                                                                                                                                                                                                                        |

Each rule keeps one active incident. Recent recovery needs measurable healthy evidence for that rule. An administrator can acknowledge an open incident and resolve it with an optional predefined note. Lifecycle timestamps, linked evidence and recovery duration are available in the Incidents view. The 90-day view is limited by the configured incident retention and record cap.

Telegram sends opening and recovery messages with the service, incident reference, evidence and IST timestamps. A queued test is available to an authenticated admin when delivery and scheduler credentials are configured. The next runner tick attempts delivery. Open and recovery messages are deduplicated by incident and kind, and a per-rule cooldown applies to new incident alerts. The delivery worker claims one record at a time, enforces 45 seconds between confirmed deliveries and retries provider failures after at least two and ten minutes, for up to three attempts. Telegram HTTP success and `ok: true` are required for the Delivered state. An ambiguous provider timeout can still mean Telegram accepted the message before the connection failed. [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage)

## Storage, deployments and usage

All telemetry uses the `portfolio-observability-v1` Redis namespace on the existing Upstash service. One Lua request writes the request's metric, dependency spans, health state and optional trace and deployment observations. The metric index tracks UTC hours and trims older entries. Check hashes are keyed by UTC day, target and five-minute slot. Retries of a check in the same slot are idempotent. A revision-checked Lua update handles incidents, error dispositions, alert leases and settings to prevent concurrent edits from overwriting each other.

| Data                                                    | Retention and bounds                                                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aggregate metrics, check history and error dispositions | 30 days by default, configurable from 7–30. Error dispositions are capped at 250. Metric hashes expire per UTC hour and check hashes per UTC day. |
| Sampled trace summaries and details                     | 7 days by default, configurable from 1–14. A UTC day's keys share an expiry and an 80-record cap.                                                 |
| Incidents                                               | 90 days by default for closed history, configurable from 7–90. At most 200 records, with active incidents prioritized.                            |
| Alert history                                           | 30 days by default, configurable from 7–30. At most 200 records, with pending work prioritized.                                                   |
| Deployment metadata                                     | Up to 32 observed deployments. Metadata keys expire after 90 days without an observation.                                                         |

The deployment view uses Vercel runtime deployment ID, Git commit, branch and environment when provided. First and last seen times reflect traffic reaching the instrumented runtime. Build creation time and provider deployment status are available in Vercel. The impact view compares equal complete UTC periods before and after first observation, up to 24 hours per side, and skips the rollout hour. The windows describe observed traffic and can contain traffic from any overlapping releases. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

The usage view counts recorded application requests, observed Redis and Gemini operations, tokens supplied by Gemini, metric buckets, retained trace records and checks. The Redis count excludes the telemetry store's writes and monitor processing. It cannot measure provider billing, the account's storage bytes, global quotas, Vercel build usage or other applications. Use provider dashboards for those values.

## GitHub Actions external monitor

[Portfolio uptime monitor](https://github.com/mazharshaik36/mazhar-portfolio/actions/workflows/portfolio-health.yml) uses a standard `ubuntu-24.04` GitHub-hosted runner on the public repository. Both the schedule (`2-57/5 * * * *`, UTC) and **Run workflow** use the same job. It runs on `main`, with read-only repository permission, one active run and a two-minute job limit. The job checks repository visibility before allocating a runner and requires the repository variable `OBSERVABILITY_MONITOR_ENABLED=true`. It uses Node.js 24 and skips dependency installation, caches and artifacts.

Generate a dedicated 32-byte random credential as hexadecimal. Pass the same value privately through standard input to `gh secret set OBSERVABILITY_MONITOR_SECRET` and `vercel env add OBSERVABILITY_MONITOR_SECRET --environment production --sensitive`. Keep the value out of command arguments, terminal output and files tracked by Git. When rotating a credential, disable `OBSERVABILITY_MONITOR_ENABLED`, update both secret stores, deploy production with the new value, then re-enable the job and verify a real report with **Run workflow**. The same variable pauses the runner and its Telegram delivery worker.

The runner requests only the fixed production frontend and `/api/health`, then submits observations to bearer-protected `POST /api/health?action=report`. Public liveness returns `{"status":"ok"}` for GET and an empty body for HEAD. Each probe has an eight-second timeout and the report has a 25-second timeout. Either a measured failure or an unaccepted report fails the GitHub job. Successful retries in an already recorded five-minute slot preserve its first recorded result.

Scheduled jobs can be delayed or dropped under load even with the off-hour offset. Schedules can also be disabled after 60 days of public repository inactivity. Check run history and re-enable the workflow in GitHub when needed. Hosted jobs use fresh machines. If the report endpoint is down or the job never starts, its unsubmitted observations cannot survive into the next hosted job. Those slots appear as missing. The app can record target failures while its report endpoint remains reachable. An existing always-on Node.js 24 host is an alternative when durable spooling is required. On that host point `OBSERVABILITY_MONITOR_STATE_FILE` to a private persistent directory and run a single instance every five minutes. The script keeps up to 46 hours of pending measurements on that host. [GitHub schedule behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) · [Vercel cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

Portfolio Intelligence 4.1 batches observation writes and records classified receipts through the existing incident-state transaction. System Health surfaces scheduler evidence and measured application budgets within its existing views. [Operational reliability and standby cutover](OPERATIONAL_RELIABILITY.md)

### Free-tier consumption

| Resource       | Scheduled monthly estimate                                                                                                                                                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub Actions | 8,640 runs in a 30-day month or 8,928 in a 31-day month. Roughly 8,640–8,928 execution minutes if each run takes one minute, with a two-minute job ceiling. Standard public-repository runners do not draw from the private compute allowance. Keep the repository public or leave the workflow disabled.                                           |
| Vercel Hobby   | 25,920–26,784 incoming requests, of which 17,280–17,856 invoke the health function. This excludes manual dispatches and other site traffic. Hobby includes 1 million CDN requests and function invocations, with separate CPU, memory and transfer limits.                                                                                          |
| Upstash Free   | Typically 7–9 Redis client commands per scheduled report without Telegram, or about 60,480–80,352 monthly. An attempted Telegram delivery can add four client commands. The database shares its 500,000-command limit with normal site traffic, and commands above the free limit fail rather than adding charges. Compare actual usage in Upstash. |

The monitor uses no paid runner, repository storage or Gemini generation. [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · [Vercel Hobby limits](https://vercel.com/docs/plans/hobby) · [Upstash Free limits](https://upstash.com/pricing/redis)

### Authorize Telegram

1. Create a bot with `/newbot` in [@BotFather](https://t.me/BotFather). Open a private chat with the new bot and send `/start`, or have the intended group owner add the bot and send an addressed command in the group.
2. Use the numeric ID of that authorized chat. For a new bot, Telegram's `getUpdates` response includes it as `message.chat.id` after the message arrives. Make the request from a private terminal using an in-memory token and output only the chat ID. Keep bot tokens out of browser URLs and shell history. [Telegram getUpdates](https://core.telegram.org/bots/api#getupdates)
3. Add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as sensitive Production variables in the Vercel dashboard. Set `OBSERVABILITY_ALERTS_ENABLED=true` if it is absent, then deploy. In **System Health → Alerting**, queue **Send Test Notification** for the authorized destination and check delivery after a runner tick.

To look up the ID from the new bot's `/start` message, run this in a private terminal. The token prompt hides input and the command prints a numeric ID only when one chat matches.

```sh
printf 'Bot token: ' >&2
IFS= read -rs portfolio_bot_token
printf '\n' >&2
TELEGRAM_BOT_TOKEN="$portfolio_bot_token" node --input-type=module <<'JS'
try {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!/^\d{5,20}:[A-Za-z0-9_-]{20,100}$/.test(token ?? '')) throw new Error();
  const response = await fetch('https://api.telegram.org/bot' + token + '/getUpdates', {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  const updates = await response.json();
  if (!response.ok || updates.ok !== true) throw new Error();
  const ids = new Set(updates.result.flatMap(({ message }) =>
    /^\/start(?:@[A-Za-z0-9_]+)?$/.test(message?.text ?? '') && Number.isSafeInteger(message.chat?.id)
      ? [message.chat.id] : []
  ));
  if (ids.size !== 1) throw new Error();
  console.log([...ids][0]);
} catch {
  console.error('Could not identify one chat. Send /start in the intended chat and retry.');
  process.exitCode = 1;
}
JS
unset portfolio_bot_token
```

Passive telemetry starts in production when the existing Upstash variables are set. All server variables stay private. `OBSERVABILITY_ENABLED=false` pauses new passive request telemetry. The worker has a separate monitor credential, so pause it at its scheduler if you need to suspend checks and alert delivery as well.

| Variable                                                                                                                           | Default or requirement                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `OBSERVABILITY_MONITOR_SECRET`                                                                                                     | 64 hex characters shared by production and the external runner                    |
| `OBSERVABILITY_MONITOR_ENABLED`                                                                                                    | GitHub Actions repository variable. Set to `true` to run on public `main`.        |
| `OBSERVABILITY_MONITOR_STATE_FILE`                                                                                                 | Optional runner-local spool path                                                  |
| `OBSERVABILITY_TRACE_SAMPLE`                                                                                                       | `0.1`, with a range of 0–1                                                        |
| `OBSERVABILITY_TRACE_DAYS`, `OBSERVABILITY_METRIC_DAYS`, `OBSERVABILITY_INCIDENT_DAYS`, `OBSERVABILITY_ALERT_DAYS`                 | `7`, `30`, `90`, `30`                                                             |
| `OBSERVABILITY_MIN_REQUESTS`, `OBSERVABILITY_API_ERROR_RATE`, `OBSERVABILITY_REDIS_ERROR_RATE`, `OBSERVABILITY_GEMINI_QUOTA_COUNT` | `20`, `0.05`, `0.10`, `3`                                                         |
| `OBSERVABILITY_FRONTEND_SLO`, `OBSERVABILITY_API_SLO`, `OBSERVABILITY_NON_AI_P95_MS`, `OBSERVABILITY_AI_P95_MS`                    | `0.999`, `0.995`, `500`, `5000`                                                   |
| `OBSERVABILITY_ALERTS_ENABLED`, `OBSERVABILITY_ALERT_COOLDOWN`                                                                     | Disabled unless `true`, 30-minute default cooldown adjustable from 5–1440 minutes |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`                                                                                           | Required for Telegram delivery                                                    |

## Performance, access and verification

The runtime uses `waitUntil` for an independent telemetry write. Storage timeouts are isolated from application responses. Invocation termination or storage outages can still drop records. The local Node.js 24 benchmark used seven alternating rounds of 10,000 requests, a JSON response and three timed spans with an in-memory deferred sink after warmup. The median baseline was 2.22 µs per request and the instrumented median was 6.46 µs, an increment of 4.24 µs. The measurement covers local instrumentation CPU and promise overhead. Network overhead, provider usage and cold starts are outside this measurement. [Vercel waitUntil](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#waituntil)

Set a narrow reporting period and leave optional refresh off on a shared free-tier Upstash database to reduce read traffic. The public bundle does not load the health dashboard. Detailed endpoints reuse the existing admin cookie, session expiry, login quota and same-origin write checks. Responses are private and `no-store`. The server limits incoming bodies, validates allowed operations and redacts URLs, raw queries, headers, IPs, identities, keys, stack traces and AI content from operational records. The scheduler credential uses constant-time comparison and the runner and Telegram worker use fixed destinations.

Run `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`, `npm test` and `npm run test:e2e`. Set `ANALYTICS_TEST_REDIS_BIN` and `ANALYTICS_TEST_REDIS_CLI` to local Redis executables for the Unix-socket integration test. The browser suite uses fixture authentication and data. The same unit suite exercises stream completion and cancellation, minimal public liveness, incident recovery, no-data safety and mocked Telegram delivery.

| Symptom                      | Check                                                                                                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stale or Unknown             | Check the last observation, GitHub Actions run history, repository visibility, the enable variable and the production secret deployment.                                      |
| GitHub job failed            | A reported check failure may appear in history. A rejected or unreachable report leaves the slot missing on hosted runners. Verify public liveness and the Production secret. |
| Protected request fails      | Verify the analytics session and existing Upstash configuration. If liveness succeeds while telemetry fails, check the provider status and quota separately.                  |
| Alert stays Pending          | Confirm runner ticks and review delivery history for provider errors or cooldowns. Confirm the destination and its bot permission privately.                                  |
| No deployment comparison yet | Wait for instrumented requests to record the deployment, then for complete hours with samples on both sides.                                                                  |

To roll back quickly, pause the external runner and promote the desired previous production deployment through Vercel. For a lasting code rollback, use a reviewed follow-up Git commit. The dedicated operational keys follow their existing retention and caps. Analytics, campaign and AI records use their existing namespaces. Review public liveness and protected-route access after promotion, and resume the runner only on a release that supports its authenticated reporting endpoint.

## Portfolio Intelligence 4.1 — Operational Acceptance

Acceptance date: 2026-12-10 (IST).

This section supersedes earlier standby and pending-cutover status
descriptions. Existing architecture and rollback procedures remain valid.

### Scheduler migration

- Active recurring provider: Cloudflare Workers.
- Worker: portfolio-uptime-monitor.
- Schedule: `2-57/5 * * * *`.
- GitHub recurring schedule removed; manual dispatch retained.
- Public Worker and preview URLs remain disabled.
- Production monitoring credentials rotated and synchronized.
- Fetch redirect compatibility enabled without weakening redirect checks.
- Active Worker version: b91ab5a6-f782-42ac-9c41-04ac5f4b803e.
- Compatibility fix commit: 427d00e.

### Hosted execution acceptance

| Execution (IST) | Observations | Healthy | Revision | Duplicate | Evaluation latency |
| --------------- | -----------: | ------- | -------: | --------- | -----------------: |
| 19:17:37        |            2 | Yes     |       11 | No        |             657 ms |
| 19:22:37        |            2 | Yes     |       12 | No        |             401 ms |
| 19:27:37        |            2 | Yes     |       13 | No        |             454 ms |

Three consecutive unattended executions succeeded, recording six
observations and advancing incident evaluation without duplicate reports.

Mean observation-to-evaluation elapsed time: 504 ms.
This is not Worker CPU consumption.

### Hosted resource measurements

Cloudflare dashboard evidence supplied by the owner:

- Workers Free plan confirmed: USD 0 monthly subscription.
- Daily request allowance displayed: 100,000.
- CPU allowance displayed: 10 ms.
- Active deployment median CPU: 1.52 ms.
- Active deployment recorded error rate: 0%.
- All-version CPU P50: 1.21 ms.
- All-version CPU P90/P99/P99.9: 2.85 ms.
- Reported memory percentiles: 1.57 MB.
- Wall time P50: 720 ms; P99: 916 ms.
- Recorded CPU and memory limit violations: zero.
- Two historical uncaught exceptions belong to the previous version.
- No errors recorded for the corrected active version in the snapshot.

The dashboard snapshot may lag recent execution logs.
Percentile measurements cover a small initial sample.

### Projected monitoring consumption

- Scheduled executions: 288 per day; 8,928 per 31-day month.
- Normal outbound requests: three per execution.
- Outbound requests: 864 per day; 26,784 per 31-day month.
- Projected daily invocations represent 0.288% of the displayed
  100,000-request daily allowance.
- No paid infrastructure or subscription upgrade introduced.

These are workload projections, not account-wide usage measurements.

### Contact and resume release

- Production release commit: 75a5d4b.
- Updated resume and contact details deployed successfully.
- 48 Node.js tests passed; one Redis integration test skipped.
- 87 Playwright browser tests passed.
- Zero failed tests and zero npm audit vulnerabilities.
- Tracked and staged repository secret scans passed.
- Local ignored environment files contain credential findings.
- All 32 checked production assets matched the validated local build.
- Public routes and private analytics authentication checks passed.

### Acceptance limitations

- Long-term scheduler reliability remains to be observed.
- Provider-wide resource consumption remains unverified.
- Authenticated production dashboard testing remains unverified.
- Live Career Gemini and Career Telegram delivery remain unverified.
- The latest contact release skipped one Redis integration test because
  the local Redis executable was unavailable.
- No synthetic production incidents or career records were created.

### Final status

Portfolio Intelligence 4.1 operational acceptance passed for the
observed scheduler, resource measurements and confirmed Free plan.

Retain the existing five-minute schedule, authentication controls,
resource safeguards and documented rollback procedure.

No additional scheduler, application or infrastructure changes are
required based on the acceptance evidence.
