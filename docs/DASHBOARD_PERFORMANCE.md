# Portfolio Intelligence performance

## Findings and changes

- The authenticated shell referenced the public entry. Chrome downloaded the public application bundle before loading Dashboard and then Overview. The server now selects a dedicated analytics entry only after validating the session. The public entry has no route into the dashboard, and every dashboard section loads on demand. The Dashboard starts the Overview report while the Overview module loads, so the shell can render independently.
- The first Overview already made one data request. Initializing any other module or adding a separate bootstrap call would increase its workload. Overview, Traffic Sources and Engagement can use the same report when their filters agree. The fixture sequence Overview → Traffic Sources → Overview previously made three report requests.
- An uncached aggregate read 91 daily index ranges across 19 batches in the 90-day retention fixture. The full-history read keeps the same range, ordering and daily cap. Full scans use at most 12 days per batch and stream each batch in order. Cursor and journey reads keep their existing small batches. The aggregate loads the campaign catalog in parallel with the scan, and campaign reporting shares one catalog read with aggregation.
- Source attribution can depend on the earliest retained activity for a session. Fixed periods, comparisons and aggregate accuracy still depend on retained history. The optimized API preserves the same calculation and response shape. The existing 30-second Redis aggregate cache and ingestion, pagination, telemetry, trace sampling, and monitor schedules retain their existing behavior.

## Authenticated request lifecycle

The page request validates the signed cookie and Redis session before serving the private entry. Each protected API request continues to validate the session and applies the existing same-origin, input and authorization rules. Static build assets contain no report data. Authenticated HTTP responses retain `no-store`.

The browser keeps up to eight exact report results in document memory for at most 15 seconds. Reuse is bounded by the remaining session lifetime and the age of the server snapshot. Canonical query parameters include the selected range and filters. Concurrent requests for the same query share an in-flight request, and the last subscriber cancelling aborts obsolete work. Old filter results cannot replace a newer scope.

Manual refresh, campaign writes and changes to browser exclusion invalidate retained report data. Logout and `401` responses clear the report cache, abort pending reports and notify other open dashboard tabs. Session expiry and restored browser history return to server validation. Browser storage holds preferences and date selection. Reports, sessions and protected operational information stay out of persistent browser storage.

Polling is opt-in and runs on the active view. The 30-second timer skips hidden pages and in-flight requests. Failures defer further polling with a 30-, 60- or 120-second delay. Manual refresh still works during backoff. Health, incidents, alert history, Settings and paginated data use their existing read paths and have no report-memory cache. Missing and stale monitor data remain Unknown under the established freshness rules.

## Browser comparison

Baseline `d6b7c29`. Chrome on macOS with a Vite preview and the repository's 248-event fixture. Six samples per device and version. Each sample started in a fresh browser context, signed in through the local HTTP flow, and observed the shell heading and first KPI using a DOM mutation observer. Times are medians in milliseconds. Desktop and tablet used local networking. Mobile used 80 ms simulated latency, 200,000 bytes/s download and 100,000 bytes/s upload. Return navigation measured Traffic Sources → Overview after both modules had loaded. Negative improvement denotes a slower median.

| Measurement                                          | Device           |    Before |    After |      Improvement | Samples per version |
| ---------------------------------------------------- | ---------------- | --------: | -------: | ---------------: | ------------------: |
| Login POST                                           | Desktop          |      44.0 |     53.7 | −9.7 ms (−22.0%) |                   6 |
| Login POST                                           | Tablet           |      48.6 |     52.6 |  −4.0 ms (−8.2%) |                   6 |
| Login POST                                           | Throttled mobile |      95.1 |    103.8 |  −8.7 ms (−9.1%) |                   6 |
| Authenticated shell                                  | Desktop          |     431.9 |    332.5 |  99.4 ms (23.0%) |                   6 |
| Authenticated shell                                  | Tablet           |     417.8 |    335.0 |  82.8 ms (19.8%) |                   6 |
| Authenticated shell                                  | Throttled mobile |    1242.6 |    859.2 | 383.4 ms (30.9%) |                   6 |
| First Overview KPIs                                  | Desktop          |     750.3 |    357.4 | 392.9 ms (52.4%) |                   6 |
| First Overview KPIs                                  | Tablet           |     740.3 |    359.5 | 380.8 ms (51.4%) |                   6 |
| First Overview KPIs                                  | Throttled mobile |    1653.3 |   1025.7 | 627.6 ms (38.0%) |                   6 |
| Warm return to Overview                              | Desktop          |      31.2 |     14.6 |  16.6 ms (53.2%) |                   6 |
| Warm return to Overview                              | Tablet           |      16.6 |     13.7 |   2.9 ms (17.5%) |                   6 |
| Warm return to Overview                              | Throttled mobile |     185.3 |     14.5 | 170.8 ms (92.2%) |                   6 |
| Initial compressed JavaScript                        | All              | 148,508 B | 88,644 B | 59,864 B (40.3%) |                  18 |
| Initial dashboard data requests                      | All              |         1 |        1 |           0 (0%) |                  18 |
| Report requests for the complete navigation sequence | All              |         3 |        1 |        2 (66.7%) |                  18 |

The small fixture login samples varied. Password hashing, session verification and login rate limits are unchanged. Chrome saw a mobile first report network median of 106.6 ms before and 137.8 ms after, while the first KPIs arrived earlier because the request started sooner. The desktop and tablet first report network medians were 3.8 → 2.5 ms and 2.1 → 2.1 ms. The login and report timing samples include local network behavior and test load. Isolated React render duration and production serverless cold-start overhead were **NOT MEASURED**.

The public home page was measured separately with six interleaved fresh-context samples per version and device, locally served compressed assets and third-party requests blocked. Chrome recorded the portfolio brand's first DOM render. Dashboard and AI workspace modules stayed unloaded during the public startup.

| Public measurement            |    Before |     After |      Improvement | Samples per version |
| ----------------------------- | --------: | --------: | ---------------: | ------------------: |
| Desktop first render          |  135.4 ms |  114.7 ms |  20.7 ms (15.3%) |                   6 |
| Throttled mobile first render |  979.6 ms |  997.0 ms | −17.4 ms (−1.8%) |                   6 |
| Compressed JavaScript         | 133,058 B | 133,349 B |   −291 B (−0.2%) |                  12 |
| Initial script requests       |         1 |         3 |               −2 |                  12 |

Vite preloads the public entry's shared dependencies in parallel. The throttled comparison shows a small local regression. Production public render timing was **NOT MEASURED**.

## API and Redis comparison

The actual analytics handler and Upstash SDK ran against a fixture transport with a modeled 12 ms delay per Redis transport call. The 248- and 6,000-event datasets were distributed over 90 days. Six independent cold-aggregate (`fresh=1`) and six immediately warmed reads per range, dataset and version used the same authenticated session. Byte counts are uncompressed API bodies. Rows below report medians. The Redis integration suite separately verifies order, retention and actual command batching on isolated Redis.

| Events and selected range               | API before | API after |      Improvement | Response before and after | Samples per version |
| --------------------------------------- | ---------: | --------: | ---------------: | ------------------------: | ------------------: |
| 248 · 7 days                            |   296.3 ms |  144.3 ms | 152.0 ms (51.3%) |                   3,843 B |                   6 |
| 248 · 30 days                           |   297.2 ms |  137.8 ms | 159.4 ms (53.6%) |                   5,441 B |                   6 |
| 248 · 90 days                           |   296.7 ms |  137.2 ms | 159.5 ms (53.8%) |                   8,092 B |                   6 |
| 6,000 · 7 days                          |   367.9 ms |  211.4 ms | 156.5 ms (42.5%) |                   3,915 B |                   6 |
| 6,000 · 30 days                         |   375.4 ms |  230.7 ms | 144.7 ms (38.5%) |                   5,558 B |                   6 |
| 6,000 · 90 days                         |   384.1 ms |  344.8 ms |  39.3 ms (10.2%) |                   8,314 B |                   6 |
| 6,000 · warm 30-day cache read          |    27.4 ms |   27.2 ms |    0.2 ms (0.7%) |                   5,558 B |                   6 |
| Cold-aggregate Redis transport calls    |         22 |        11 |         11 (50%) |                         — |                  36 |
| Cold-aggregate Redis client commands    |         94 |        94 |           0 (0%) |                         — |                  36 |
| Warm Redis transport calls and commands |          2 |         2 |           0 (0%) |                         — |                  36 |

The same-range browser sequence removed two API invocations and four Redis commands when those two requests would otherwise have been aggregate cache hits. The timing protocol includes authentication, aggregation, transport and serialization in the API total. Executor time in hosted Redis and aggregation-only CPU were **NOT MEASURED**. The test did not exercise production Redis load, and six samples per condition are too few for a useful API p95.

The local telemetry microbenchmark used seven alternating 10,000-call rounds with a JSON handler, three spans and an in-memory deferred sink. Median overhead was 4.50 µs per request in this run. The previous measurement was 4.24 µs under the same workload design. The production recorder stays deferred and uses its existing bounded write. An individual request's span additions and sampling do not incur a separate write per span. Provider transport and production overhead were **NOT MEASURED**.

## Free-tier safeguards

The report-memory cache adds no Redis keys or persistent browser storage. Full scans keep the same command count and retention coverage. A larger pipeline can transfer more events at once. The 12-day limit and existing 500-record day cap bound that batch, while the legacy cursor paths retain their smaller read batches. The lower request count on warm navigation avoids the corresponding serverless invocations and telemetry. Monitoring configuration, alert delivery, storage caps, and Gemini call paths remain in place. Production account usage and authenticated latency require authorized access. The local timings cannot establish those values.

## Portfolio Intelligence 4.0

Baseline `0e54d4f` and the 4.0 release candidate used the same Chrome, Vite preview, local authentication and 248-event fixture methodology described above. Each timed dashboard device used six new browser contexts and DOM mutation timing for the shell and first Overview KPIs. Mobile used the same 80 ms latency, 200,000 B/s download and 100,000 B/s upload.

| Dashboard measurement                 | Device           |     3.1 |     4.0 | 4.0 minus 3.1 | Samples per version |
| ------------------------------------- | ---------------- | ------: | ------: | ------------: | ------------------: |
| Authenticated shell (ms)              | Desktop          |   332.5 |   307.0 | -25.5 (-7.7%) |                   6 |
| Authenticated shell (ms)              | Tablet           |   335.0 |   307.5 | -27.5 (-8.2%) |                   6 |
| Authenticated shell (ms)              | Throttled mobile |   859.2 |   847.0 | -12.2 (-1.4%) |                   6 |
| First Overview KPIs (ms)              | Desktop          |   357.4 |   328.9 | -28.5 (-8.0%) |                   6 |
| First Overview KPIs (ms)              | Tablet           |   359.5 |   328.2 | -31.3 (-8.7%) |                   6 |
| First Overview KPIs (ms)              | Throttled mobile | 1,025.7 | 1,032.3 |  +6.7 (+0.6%) |                   6 |
| Warm return to Overview (ms)          | Desktop          |    14.6 |    19.4 | +4.9 (+33.7%) |                   6 |
| Warm return to Overview (ms)          | Tablet           |    13.7 |    17.9 | +4.2 (+31.0%) |                   6 |
| Warm return to Overview (ms)          | Throttled mobile |    14.5 |    19.1 | +4.6 (+31.8%) |                   6 |
| Initial compressed JavaScript (B)     | All              |  88,644 |  89,204 |  +560 (+0.6%) |                  18 |
| Initial API and report requests       | All              |       1 |       1 |        0 (0%) |                  18 |
| Initial career API or Gemini requests | All              |       0 |       0 |             0 |                  18 |
| Warm navigation requests, median      | All              |       1 |       1 |        0 (0%) |                  18 |

All 18 initial loads downloaded the original Overview data and no career route chunks. The additional 560 bytes contain sidebar navigation and lazy import references in the private entry. Seventeen of 18 full navigation sequences reused the first response in the initial 4.0 run. A mobile sequence made a second request in this run. The age-instrumented repeat reused the report in all 18 sequences with snapshots within the normal 30-second age limit. The suite separately verifies an expired report refresh. The exact snapshot age in the outlying first run was unavailable. The repeated first-KPI medians were 334.1 ms desktop, 340.1 ms tablet and 1,039.8 ms throttled mobile. The original mobile first-KPI ranges were 1,008.3–1,106.0 ms for 3.1 and 1,021.7–1,060.3 ms for 4.0. The warm return medians differed by 4.2–4.8 ms in these six-sample runs.

### Public startup

The 3.1 archive and 4.0 builds were served with gzip in alternating fresh-context samples. Chrome recorded the public brand’s first DOM render. The desktop and mobile timings below come from the same interleaved run. The public startup JavaScript and CSS asset hashes match the 3.1 archive.

| Public measurement                 |     3.1 |     4.0 | 4.0 minus 3.1 | Samples per version |
| ---------------------------------- | ------: | ------: | ------------: | ------------------: |
| Desktop first render (ms)          |    80.1 |    83.1 |  +3.0 (+3.8%) |                   6 |
| Throttled mobile first render (ms) | 1,003.8 |   999.2 |  -4.6 (-0.5%) |                   6 |
| Compressed JavaScript (B)          | 133,349 | 133,349 |        0 (0%) |                  12 |
| Initial script requests            |       3 |       3 |        0 (0%) |                  12 |

Desktop first-render samples ranged from 73.9–90.5 ms for 3.1 and 75.4–98.1 ms for 4.0. Throttled mobile ranges were 991.9–1,008.7 ms and 990.0–1,008.7 ms. The small timing differences occurred with identical public assets. Browser tests and the benchmark verified that private modules did not load on the public startup path.

### API and Redis

The same 248- and 6,000-event datasets and 12 ms modeled Redis transport ran six cold and six warm API requests for each date range. Results include authentication and serialization. Changes in host timing are visible in the 6,000-event cases even though the report query, command counts and response bytes match.

| Events and range | 3.1 cold API (ms) | 4.0 cold API (ms) |   4.0 minus 3.1 | Samples per version |
| ---------------- | ----------------: | ----------------: | --------------: | ------------------: |
| 248 · 7d         |             144.3 |             138.7 |    -5.7 (-3.9%) |                   6 |
| 248 · 30d        |             137.8 |             139.3 |    +1.5 (+1.1%) |                   6 |
| 248 · 90d        |             137.2 |             139.8 |    +2.6 (+1.9%) |                   6 |
| 6,000 · 7d       |             211.4 |             183.9 |  -27.4 (-13.0%) |                   6 |
| 6,000 · 30d      |             230.7 |             185.7 |  -45.1 (-19.5%) |                   6 |
| 6,000 · 90d      |             344.8 |             211.8 | -133.1 (-38.6%) |                   6 |

All 36 cold requests in each version used 11 Redis transport calls and 94 client commands. The 36 warm requests used two transport calls and two commands each. Twelve equivalent protected report bodies matched byte-for-byte, with both data volumes and all three ranges across cold and warm requests. The isolated Redis test measured four commands for Career Overview beyond the existing session check, with no command added to Analytics Overview.

### Career views

The same fresh-context fixture navigation used MutationObserver timestamps from each navigation to rendered results. Career data was empty. Each initial career view used one read. A return to Career Overview used the document cache in all 18 samples and generated zero additional career requests. Opening Job Match AI generated zero Gemini or write requests.

| Career view                      | 3.1           | Desktop (ms) | Tablet (ms) | Throttled mobile (ms) | Samples per device |
| -------------------------------- | ------------- | -----------: | ----------: | --------------------: | -----------------: |
| Career Overview initial KPIs     | Not available |        316.8 |       316.7 |                 407.5 |                  6 |
| Application table empty state    | Not available |        318.6 |       320.0 |                 418.3 |                  6 |
| Cached return to Career Overview | Not available |          2.2 |         2.2 |                   3.8 |                  6 |
| Job Match assessment history     | Not available |        314.5 |       312.7 |                 399.0 |                  6 |
| Follow-up queue empty state      | Not available |        312.1 |       312.3 |                 402.8 |                  6 |

Authenticated production render duration, live provider quotas and account-wide resource use were **NOT MEASURED**. Review [Career Intelligence](CAREER_INTELLIGENCE.md) for storage bounds, measured fixture costs and optional notification consumption.

## Portfolio Intelligence 4.1

The 4.1 comparison uses the 4.0 Vite preview, local admin sign-in and 248-event fixture methodology. Six new Chrome contexts per device recorded the shell and first KPI DOM mutations. Simulated mobile networking used 80 ms latency, 200,000 B/s downstream and 100,000 B/s upstream.

| Dashboard measurement                                          |     4.0 |     4.1 |    Difference | Samples per version |
| -------------------------------------------------------------- | ------: | ------: | ------------: | ------------------: |
| Desktop shell (ms)                                             |   307.0 |   331.0 | +24.0 (+7.8%) |                   6 |
| Desktop first Overview KPIs (ms)                               |   328.9 |   354.6 | +25.7 (+7.8%) |                   6 |
| Desktop warm return to Overview (ms)                           |    19.4 |    17.7 |  -1.8 (-9.0%) |                   6 |
| Tablet shell (ms)                                              |   307.5 |   325.9 | +18.4 (+6.0%) |                   6 |
| Tablet first Overview KPIs (ms)                                |   328.2 |   349.4 | +21.1 (+6.4%) |                   6 |
| Tablet warm return to Overview (ms)                            |    17.9 |    18.5 |  +0.6 (+3.1%) |                   6 |
| Throttled mobile shell (ms)                                    |   847.0 |   847.2 |  +0.2 (+0.0%) |                   6 |
| Throttled mobile first Overview KPIs (ms)                      | 1,032.3 | 1,014.1 | -18.2 (-1.8%) |                   6 |
| Throttled mobile warm return to Overview (ms)                  |    19.1 |    19.2 |  +0.1 (+0.5%) |                   6 |
| Compressed startup JavaScript (B)                              |  89,204 |  89,198 |    −6 (<0.1%) |                  18 |
| Initial report requests                                        |       1 |       1 |             0 |                  18 |
| Initial Career chunks, Career API requests and Gemini requests |       0 |       0 |             0 |                  18 |

The desktop first-KPI range was 308.3–358.3 ms in 4.0 and 324.2–763.0 ms in the 4.1 run. Six additional alternating desktop samples per build measured 327.6 ms for 4.0 and 348.4 ms for 4.1, with overlapping ranges of 321.1–427.6 ms and 327.0–369.7 ms. The private startup used the same modules and report query. In the paired test the median report transport was 1.8 ms for each build, while shell medians were 306.5 ms and 323.3 ms. These local runs registered a desktop slowdown without establishing a code-path regression. The primary throttled-mobile ranges were 1,021.7–1,060.3 ms and 998.3–1,038.2 ms.

One report served the entire Overview → Traffic Sources → Overview sequence in all 18 age-instrumented 4.1 samples and all 12 paired desktop samples. The older isolated extra request was not reproduced under the normal fixture sequence. A targeted browser check deliberately supplies an aged server snapshot and verifies exactly one refresh, followed by cache reuse. Existing navigation, filter-race, expiry, sign-out and auto-refresh tests passed without changing browser cache policies.

### Public startup and Career views

Alternating 4.0 and 4.1 public samples in new Chrome contexts used the same gzip server. Both public HTML and startup assets matched the 4.0 archive. Initial JavaScript remains 133,349 B.

| Public first render   |   4.0 |   4.1 |   Difference | Samples per version |
| --------------------- | ----: | ----: | -----------: | ------------------: |
| Desktop (ms)          |  75.4 |  76.4 | +1.0 (+1.3%) |                   6 |
| Throttled mobile (ms) | 991.7 | 993.0 | +1.3 (+0.1%) |                   6 |

Each 4.1 Career navigation sample measured the first rendered result with an empty Career dataset and made one read per cold view. All 18 samples reused the cached Career Overview and issued zero writes or Gemini requests when opening Job Match AI.

| Career view (ms)       | Desktop 4.0 → 4.1 | Tablet 4.0 → 4.1 | Throttled mobile 4.0 → 4.1 | Samples per device/version |
| ---------------------- | ----------------: | ---------------: | -------------------------: | -------------------------: |
| Career Overview        |     316.8 → 318.6 |    316.7 → 316.8 |              407.5 → 404.8 |                          6 |
| Applications           |     318.6 → 320.6 |    320.0 → 318.2 |              418.3 → 408.7 |                          6 |
| Cached Career Overview |         2.2 → 2.7 |        2.2 → 2.0 |                  3.8 → 4.1 |                          6 |
| Job Match AI history   |     314.5 → 314.3 |    312.7 → 312.6 |              399.0 → 397.6 |                          6 |
| Follow-up queue        |     312.1 → 311.6 |    312.3 → 311.0 |              402.8 → 401.2 |                          6 |

### API and Redis

Across the same two data volumes, three date ranges and six samples per range, all 36 cold reports used 94 Redis commands and 11 transport calls. All 36 warm reports used two commands and two trips. All 12 cold and warm report comparisons matched byte-for-byte. The isolated Career Overview measurement stays at four Career commands plus the session lookup. The optimized external report reduced the empty-queue fixture from 11/10 to 7/6 client commands/transport calls. Resource Budget and scheduler data remain in the lazy System Health views. Authenticated production timings and provider-wide usage were **NOT MEASURED**. [Operational reliability and resource savings](OPERATIONAL_RELIABILITY.md)
