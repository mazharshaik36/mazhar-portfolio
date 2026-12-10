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
