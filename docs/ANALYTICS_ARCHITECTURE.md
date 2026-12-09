# Portfolio visitor analytics

The private workspace is Portfolio Intelligence. See the workspace guide for session reporting,
engagement, campaign metadata, AI Insights and deployment checks. [Portfolio Intelligence](PORTFOLIO_INTELLIGENCE.md)

## Data flow

On the initial portfolio load, the browser asynchronously requests its collection policy. For an
eligible browser, it generates random visitor and tab-session IDs and sends the initial page, session
and section events together. Subsequent activity uses small batches, with one retry using the same
event IDs for transient errors. The portfolio continues if policy lookup, tracking, browser storage or
Redis is unavailable.

The Vercel handler independently checks the collection policy and saved choice before accepting a
same-origin POST. It validates the request shape and supported event type. It classifies a coarse device, operating system and browser from the user agent and uses
Vercel’s approximate city, country and region metadata. The function records UTC milliseconds when it
receives the request. The dashboard and CSV use `Asia/Kolkata` for the displayed date and time, including
seconds. The CSV also includes the original UTC timestamp. Events in one batch share the server receipt
timestamp. A padded batch position and random event ID make sort order and pagination deterministic
during timestamp ties. [Vercel request headers](https://vercel.com/docs/headers/request-headers)

Section events follow portfolio navigation, including hash links and browser history. The active project
updates when opening a project or case study. A separate case study open event identifies the case study.
Historical project views are preserved as recorded. AI submits include only the event type. The existing
resume control provides a DOCX download click. The browser cannot confirm installation or completion of
the file download. The current portfolio has no dedicated resume viewer or external project destination.
The event allowlist reserves those types for corresponding UI features if they are added.

## Redis layout

Analytics uses the existing Upstash REST connection. Production records use
`portfolio-analytics-v1:` keys. AI caches and rate limits use their existing keys.

| Keys under the analytics prefix                              | Data and lifecycle                                                                                                                                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day:<UTC-day>`                                              | Lexicographically indexed chronological sorted set with score zero. Each member contains a sortable receipt timestamp, batch position, event ID and JSON record. The day is bounded to 500 accepted events. |
| `journey:<session>:<UTC-day>`                                | The same chronological member indexed by anonymous session and UTC day.                                                                                                                                     |
| `event:<event-id>`                                           | Expiring idempotency marker shared across days.                                                                                                                                                             |
| `visitor:<visitor-id>` and `class:<visitor-id>:<session-id>` | Expiring visitor and session classification state.                                                                                                                                                          |
| `ingest:<window>[:<rate-key>]` and `login[:<rate-key>]`      | Short-lived rate counters. The rate key is an HMAC of Vercel’s request IP; the raw IP is discarded. Ingestion hashes rotate daily.                                                                          |
| `admin:<session-key>`                                        | Expiring server-side session marker identified by a keyed digest.                                                                                                                                           |

A Lua operation applies rate limits, enforces daily capacity, assigns classification, deduplicates event
IDs and writes both indexes atomically. A batch with an opaque managed campaign ID also checks the
campaign catalog. For date-only
activity queries, one Lua operation counts UTC bucket ranges and reads at most the requested page.
Filters that inspect event metadata use a bounded pass over the retained date window with up to five
buckets in flight at a time to count matches. Only the selected page goes to the browser. The indexed
receipt timestamp, batch position and event ID determine order.

The original timeline used a fixed 40-row limit and a client cursor stack with no total count.
Expanded session journeys appended each segment. Refresh hid the table until the response arrived.
The timeline and session journey now replace their rows. The timeline defaults to 10 rows with
25, 50 and 100 as alternatives. Numbered navigation uses a server-receipt cutoff to keep newer events
from shifting older pages. Retention still applies in real time and can move a page to the last
available one. Auto-refresh updates the first page while visible and skips an in-progress request.

Summaries count the eligible dataset within the selected range and fixed overview periods. CSV uses
500-row cursor parts and keeps its own snapshot, independent of the timeline page size. Expanded
sessions read chronological 40-row cursor segments.

Events become unavailable to the dashboard once their exact rolling retention limit has passed. Both
copies of each day’s records expire automatically at the first UTC midnight after that limit, within
24 hours of the last eligible record in that bucket. The visitor and session classification markers
expire after the configured retention since their last accepted activity. Lowering retention applies
to reads on the next deployment. Already written buckets keep their original Redis expiry unless rewritten.
Raising retention cannot recover expired data.

## Endpoints and authentication

Vercel rewrites `/admin/analytics` to the analytics function while keeping the page URL. On a valid
session the function serves the shell that loads the separate dashboard bundle. An unauthenticated
visit receives the sign-in form. The sign-in form posts to the same page. The following actions share
the `/api/analytics?action=…` function.

| Method and action | Access and response                                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET policy`      | Public, no-store eligibility check before the browser creates analytics IDs. Returns only the current collection policy and uses no Redis commands.                                                                    |
| `POST track`      | Same-origin collection for eligible browsers. Validates an 8 KB JSON batch with up to 12 events. Returns 204 for collection or an ineligible request, 429 on capacity/rate limits and 503 when storage is unavailable. |
| `POST login`      | Same-origin password verification. The JSON response sets an expiring admin cookie. The form equivalent redirects to the dashboard on success.                                                                         |
| `GET summary`     | Authenticated overview, facets and charts.                                                                                                                                                                             |
| `GET events`      | Authenticated timeline with one-based page, page size, filtered counts and snapshot. A session ID returns chronological cursor segments.                                                                               |
| `GET export`      | Authenticated CSV with cursor and snapshot headers. Fields are quoted and formula-leading values are escaped.                                                                                                          |
| `POST preference` | Sets or clears the authenticated owner’s browser exclusion cookie.                                                                                                                                                     |
| `POST logout`     | Revokes the server session and expires the cookie.                                                                                                                                                                     |
| `POST probe`      | Authenticated, same-origin synthetic page view. It writes and reads an isolated `portfolio-analytics-probe-v1:` namespace whose records expire in 60 seconds. It leaves visitor reports untouched.                     |

The workspace adds authenticated `report`, `sessions`, `engaged`, `settings`, `campaigns`,
`campaign-export`, `campaign-write`, and `insights` actions to the same function. The endpoint
contracts are listed in the [workspace guide](PORTFOLIO_INTELLIGENCE.md).

Login uses asynchronous Node scrypt with a random salt and constant-time verification. Redis limits
login to six attempts per client and 30 globally per 15-minute window. Login creates an eight-hour
random signed session with a revocable Redis record. The deployed cookie uses the `__Host-` prefix,
`HttpOnly`, `Secure`, `SameSite=Strict` and `Path=/`. All private reads check the signature, expiry
and Redis session record. Exact origin checks and Fetch Metadata protect writes. Private responses
use `no-store`, a restrictive Content Security Policy, frame protection and `X-Robots-Tag: noindex`.
The sitemap omits the admin page. React renders event values as text, and CSV export separately
protects against spreadsheet formula injection. [Vercel cache-control documentation](https://vercel.com/docs/caching/cache-control-headers)

## Configuration and deployment

| Variable                                             | Value                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Existing server-side Upstash settings.                                                                                    |
| `ANALYTICS_ADMIN_PASSWORD_HASH`                      | Generated scrypt verifier. Set as a Vercel production secret.                                                             |
| `ANALYTICS_SESSION_SECRET`                           | Generated 32-byte secret, encoded as 64 lowercase hex characters. Set as a Vercel production secret.                      |
| `ANALYTICS_RETENTION_DAYS`                           | Integer from 1 to 90. Default 90.                                                                                         |
| `ANALYTICS_ENABLED`                                  | Defaults to enabled on Vercel production. Set to `false` to pause collection. The dashboard can still read retained data. |

1. Run `npm run analytics:credentials` in a private terminal and save the generated password in a
   password manager. Configure the hash and secret using Vercel’s production Secret settings.
2. Confirm the linked project has the Upstash settings. Set the desired retention.
3. Deploy `main` and open `/admin/analytics`. Sign in with the generated password. If desired,
   choose **Settings → Exclude this browser** to persist the exclusion after sign-out.
4. Verify that a request without a session receives 401 from the read APIs. An authenticated
   same-origin POST to `?action=probe` verifies the live write and read path without adding real traffic.

Missing or malformed authentication configuration blocks the dashboard and collection. To rotate
credentials, generate a new password and session secret, update both production secrets, and redeploy.
Rotation invalidates existing sessions.

## Local development

Use Node 24. Run `npm ci`, `npm run build`, `npm test` and `npm run test:e2e`.
Vite development, Vercel previews and automated browsers do not collect real visits. Playwright runs
the actual admin handler against in-memory test data with fixture credentials. Running
`node tests/analytics-browser-server.mjs` after a build starts the same fixture at
`http://localhost:4173/admin/analytics`. The test password is defined in
`tests/analytics-fixtures.mjs` and works only in this fixture.

The Redis integration test starts its own Redis process over a temporary Unix socket. It runs when
`redis-server` and `redis-cli` are installed. Set `ANALYTICS_TEST_REDIS_BIN` and
`ANALYTICS_TEST_REDIS_CLI` to custom binary paths. The test exercises the Upstash SDK’s command
construction and the actual Redis Lua, sorted-set ordering and expiration behavior. The production probe
additionally checks Upstash itself.

## Privacy controls

The footer’s **Privacy** button opens the disclosure, consent and opt-out controls over the
portfolio. Existing `/privacy` links redirect to the portfolio and open the dialog. The browser uses
the existing choice cookie to preserve opt-ins and opt-outs. Preference changes apply immediately.
Turning analytics off clears the browser IDs and stops pending sends where possible. Previously
accepted activity expires on schedule. Global Privacy Control, signed-in admin sessions, and
browser-specific owner exclusion override eligibility. The owner preference lasts one year.

Automatic collection is limited to trusted Vercel country codes for Australia, New Zealand and the
United States, plus India until 13 May 2027 at midnight IST. India switches to prior consent at the
scheduled start of the DPDP Act’s consent provisions. Other locations and requests with unavailable
or untrusted country metadata require the visitor to choose **Allow analytics**. The policy is a
conservative allowlist for this first-party portfolio and should be reviewed as requirements change.
[Vercel country metadata](https://vercel.com/docs/headers/request-headers) ·
[India DPDP commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf#page=2)

The browser stores a random visitor ID for up to 90 days after activity and a random tab-session ID.
A session continues through reloads and ends after 30 minutes inactive in that tab. The request contains
only recognized section, project, referrer and campaign labels. The allowlists are in `shared/analytics.ts`.
An outside referring URL outside the allowlist contributes the Referral category without its hostname.
No raw IP address, full user agent, location coordinates, fingerprint, cross-site ID, prompt, response,
search phrase, or contact value is stored. City and region are approximate and may reflect VPNs or
corporate networks.

## Metrics and limits

- **Unique visitors** counts distinct browser IDs with any matching event in the range. Reloads count
  as page views and can belong to the same session. Different browsers, storage resets and private
  browsing can create different visitor IDs for the same person.
- **Sessions** counts distinct tab-session IDs with matching events. The source, country and device
  charts count each session once, using its newest matching event in the selected range.
- **Returning visitors** counts IDs with any matching event in a later session after their first
  observed session. This is based on retained classification and browser storage.
- **Fixed time cards** show today, yesterday, seven and 30 IST calendar days. They use the non-date
  filters. The other cards and charts use the chosen date range. **Last 24 hours** is a rolling window.
- **Engagement** records visible time in roughly one-minute intervals and on hide, with capped segments.
  Average active time divides matching active seconds by all matching sessions. Hidden tabs are excluded.
  A foreground tab can still be idle, and blocked or failed sends can undercount engagement.
- **Resume, contact and AI counts** are clicks, opens or submitted interactions. AI interactions include
  chat submits, role-fit starts and search starts. The chart also counts assistant opens.
- **Volume limits** allow 20 ingestion batches per client and 120 globally per minute. Each UTC day
  admits up to 500 events, including initial section/session events. Once full, new events are dropped
  until the next UTC day. High usage, quota exhaustion, bots that evade filtering, storage restrictions
  and visitor consent affect coverage. The dashboard reports accepted events only.
- **Free tier** bounds the retained primary timeline to roughly 45,000 events with the default
  retention. Each event also has a session index entry. The full 90-day report reads many more
  records than a recent range. Keep polling off when not needed. Upstash quotas are shared with AI,
  and existing Redis capacity and bandwidth still apply. [Upstash Redis pricing](https://upstash.com/pricing/redis)

## Troubleshooting and rollback

| Symptom                             | Check                                                                                                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin sign-in reports unavailable   | Verify both analytics secrets and both Redis variables are set for the production deployment. Use the generated hash format and redeploy after configuration changes. |
| Login returns 429                   | Allow the 15-minute attempt window to expire. Large shared networks can share a client limit.                                                                         |
| Dashboard is empty                  | Check the collection status, IST window, filters, consent, and browser exclusion. Use the authenticated isolated probe to test Redis.                                 |
| Event requests return 429           | Check the UTC daily cap and short-window rate limits.                                                                                                                 |
| Analytics reports a temporary error | Check Vercel function and Upstash metrics for quota, connectivity or timeout errors. The API logs the action without credentials or event data.                       |

Disable collection by setting `ANALYTICS_ENABLED=false` and redeploying. The authenticated dashboard
continues to serve retained data. To restore the previous portfolio code, use Vercel’s previous production
deployment or revert the analytics commit and redeploy. The analytics Redis keys expire independently
of deployment and the existing AI keys are unaffected.
