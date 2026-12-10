# Portfolio Intelligence

Open `/admin/analytics` on the portfolio deployment and sign in using the analytics admin
password. The link stays private and can be bookmarked with a section hash. The dashboard keeps
the analytics favicon. The portfolio keeps its own branding and privacy dialog.

| Navigation      | Use                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------- |
| Overview        | Six headline KPIs, combined traffic trend, recent sessions and engagement context             |
| Visitors        | Session-first view, raw Individual Events, filters, session timeline and event CSV            |
| Engagement      | Ordered funnel, independent feature counts, score breakdown and high-engagement sessions      |
| Traffic Sources | Source comparison, country, browser and device distribution, hourly and weekday charts        |
| Campaigns       | Private link catalog, performance, CSV, editing, archive, restore and deletion                |
| AI Insights     | On-demand factual report, optional Gemini prioritization and suggested experiments            |
| System Health   | Observed API and dependency metrics, traces, errors, incidents, deployments, usage and alerts |
| Settings        | Collection status, browser exclusion, refresh, pagination, navigation and privacy preferences |

The dashboard lazily loads sections from the authenticated shell. Links use browser-native hashes,
including `#visitors/events` and `#visitors/sessions`, and work with back and forward navigation.
The IST date selection is shared within the browser tab. Sidebar, auto-refresh and default Visitors
preferences live in local storage. Auto-refresh runs every 30 seconds when enabled on supported
sections and pauses for hidden pages, active requests, and numbered pages past the first.
AI generation runs only when requested. CSV and browser exclusion use the existing authenticated
handlers. Campaign and session dialogs reuse the portfolio dialog shell.

## System Health

Use **System → System Health** or `#system-health` to open the operational workspace. API
success comes from actual application traffic. External availability requires scheduled checks
and shows gaps explicitly. Observability shares the existing admin login and Upstash service with
dedicated operational keys. Telegram and external scheduling are optional owner configuration.
[Observability architecture and setup](OBSERVABILITY_ARCHITECTURE.md)

## Activity and reporting definitions

All dates and exact times are based on server receipt. Timestamps are stored as UTC milliseconds
and displayed in Asia/Kolkata. Events from the same request share the receipt timestamp. The
existing sorted-set index uses batch position and event ID to break ties. The browser does not send a
client event timestamp. The timeline shows chronological retained events even if some occurred
outside the filtered period.

- A visitor is a distinct random browser ID with matching activity. A session is a distinct
  anonymous tab-session ID with activity. A page view is a recorded page load. A section change
  uses a separate event. The browser rotates the session after 30 minutes idle.
- Visitor Sessions includes sessions with any matching event in range. Location and acquisition
  come from the earliest retained event. The start uses the earliest `session_started` event.
  When it is absent, the row labels its timestamp **First retained event**. Delayed delivery means
  these fields represent server receipt rather than a verified time of human action.
- Active time sums unique foreground heartbeat deltas inside the range. The mean divides those
  seconds by all matching sessions. Engaged sessions recorded at least ten active seconds or at
  least one scored interaction. Meaningful interaction counts exclude page views, session starts
  and heartbeats. The Individual Events table hides heartbeats by default and can include them
  explicitly. Retried event IDs are idempotent. Only adjacent unsent duration deltas can be combined,
  within the existing 75-second segment cap. A lost request or an abruptly closed browser can
  undercount. Foreground time can include idle reading.
- Resume download clicks measure clicks on the DOCX link. The existing `resume_viewed` type is
  understood by reporting. A click provides no evidence that a file finished downloading.
  Contact interactions count contact-menu opens and email, LinkedIn or GitHub clicks. AI interaction
  totals count submitted public assistant, role-fit and search events. Raw history includes the
  assistant-open event. `case_study_opened` distinguishes new case study opens from project views.
  Existing project views do not establish historical case study opens.
- Headline cards compare an immediately preceding window of equal elapsed length when that window
  fits retention and each period has at least five matching sessions. A zero baseline displays the
  previous value instead of a percentage. Today, yesterday, seven-day and 30-day visitor counts
  use fixed IST calendar windows. Hourly trend bins use IST wall-clock hours, daily bins use IST
  dates and longer periods use Monday-start weeks. Empty bins represent zero recorded activity.

### Funnel and scoring

The funnel advances at most one stage per retained event and at most once per session per stage.
The first matching `page_view` must occur in the selected range. The next events must occur in
index order and in the same range. A session continuing across midnight can progress when both
days are selected. A prior-day page view does not advance a funnel restricted to today. Stage,
conversion and drop-off percentages use the preceding stage as the denominator. Overall conversion
uses the entry stage. An empty denominator displays no percentage.

| Stage                               | Evidence                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------- |
| 1. Portfolio visited                | Page view                                                                 |
| 2. Experience or expertise explored | Section view for Experience or Expertise                                  |
| 3. Project or case study explored   | Projects section, project view, case study open or external project click |
| 4. Resume interaction               | Resume view or download click                                             |
| 5. Contact interaction              | Contact-menu, email, LinkedIn or GitHub interaction                       |

Independent engagement counts each feature once per session whether or not the session progresses
through the funnel. The score awards Experience 5, Expertise 5, project view 10, case study open 15,
resume view 20, download click 25, assistant interaction 10, role-fit start 15, and contact 30.
Each category contributes once and the total is capped at 100. The high-engagement table starts
at 30. The score describes observed activity. Conclusions about identity, recruitment intent and
hiring outcomes require separate evidence.

## Campaign attribution

Campaign names and private descriptions stay in authenticated storage. The generator uses fixed
choices for `utm_source`, `utm_medium`, `utm_campaign` and optional `utm_content`. `utm_id` is
an opaque UUID. An optional hash directs the visitor to a portfolio section. A representative URL
contains `utm_source=linkedin&utm_medium=profile&utm_campaign=job-search` and the generated ID.
No free text is accepted in public tracking fields. Custom channels use the approved `custom`
source and a private campaign name.

Only the initial landing sets attribution for an existing tab session. Navigation, reload and later
events reuse the saved attribution. Ingestion recognizes catalog IDs after eligibility and consent
checks. Approved legacy UTM labels still classify campaign traffic. A known referring domain or
external origin supplies referrer traffic when explicit campaign evidence is absent. Direct landings
remain Direct. Historical traffic without an opaque campaign ID remains visible with its original
source and accepted labels.

Archive keeps the private entry, active link and historical performance. Restore returns it to the
active catalog. Delete removes private metadata and excludes the campaign from future catalog
reports. Already accepted events retain their tag and can be investigated as history until retention
expires. Existing links continue to open the portfolio and their approved general UTM labels can
still classify traffic. Managed ID attribution for a deleted campaign ends. Editing a campaign keeps
the ID, so previously recorded events remain grouped with the same campaign.

## AI Insights and privacy

The default minimum is 20 sessions. Change it with the optional server setting
`ANALYTICS_INSIGHT_MIN_SESSIONS` from 10 through 500. The sample floor does not change the
five-session cohort suppression rule. Sensitive and user-controlled labels are omitted. Campaign
groups are sent only as anonymous aggregates. Groups with a small complement are also withheld
where the total would reveal their size. Resume and contact trends compare equal elapsed halves
only when both counts are reportable. Low-sample reports show available factual observations and
skip the provider and recommendations.

The server generates all numeric facts from the filtered records. The existing Gemini structured
request chooses from enumerated observation topics and a fixed menu of experiments. The strict
response schema rejects prose, arbitrary metrics, extra fields and unsupported identifiers. The
dashboard identifies Gemini-prioritized and rule-based reports and renders approved text through
React. Provider timeouts, quota limits and malformed output fall back to the factual report and
rule-based experiments. Gemini receives sanitized aggregate metrics only. Visitor and session IDs,
URLs, raw histories, private campaign names and descriptions, analytics search text, and public
assistant inputs and responses are excluded from provider data.

Successful insights are cached for six hours by period, normalized filters, aggregate fingerprint
and prompt version. Provider failure fallbacks are cached for five minutes. Regeneration can bypass
the cache. Redis leases prevent duplicate requests for the same aggregate. The server also limits
provider starts to one every 45 seconds and up to 12 per 24-hour quota window. The insight interface
shows sample size, selected dates, generation time, data freshness and cache status.

## API, storage and deployment

All workspace actions share `/api/analytics?action=…` and the existing signed, revocable admin
session. Public collection continues using `policy` and `track`. Private responses use
`Cache-Control: private, no-store`. Mutations require a same-origin request. The API checks request
shape, size, input bounds and Redis session state. CSV fields are escaped for spreadsheet programs.

| Workspace action                                 | Result                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `GET report`                                     | Aggregate counts, trends, distributions, funnel and recent sessions               |
| `GET sessions`, `GET engaged`                    | Paged session summaries and high-engagement sessions                              |
| `GET events`, `GET export`                       | Raw event pages and cursor CSV, or chronological session events with a session ID |
| `GET campaigns`, `GET campaign-export`           | Filtered and sorted catalog and performance, paged JSON or CSV                    |
| `POST campaign-write`                            | Validated create, edit, archive, restore or delete with revision checks           |
| `POST insights`                                  | On-demand strict aggregate summary. Accepts a boolean `regenerate` field          |
| `GET settings`, `POST preference`, `POST logout` | Configuration, owner browser cookie and authenticated session revocation          |

Existing UTC day and session indexes are reused. Analytics history keeps its configured rolling
retention of up to 90 days and its 500-event daily cap. Reports and filtered pages use bounded
bucket reads and return errors on failed storage reads. An aggregate report reuses one retained
input snapshot across its charts and is cached for 30 seconds. The dashboard reuses matching reports
in authenticated browser memory for up to 15 seconds. [Dashboard performance](DASHBOARD_PERFORMANCE.md)

The reports can require reading the
full retained window to recover historical session starts. Recent date ranges still operate within
that bounded index. User-facing totals count accepted records, with no estimates for dropped or
uncollected traffic. Session and event pagination use receipt cutoffs to exclude incoming events
from older pages. Retention can still move the last page. The campaign catalog applies the page
snapshot to activity and new catalog entries. Edits and deletions are reflected on refresh.
All numbered tables enforce a backend maximum of 100 rows.

| Redis namespace suffix                                      | Lifetime and purpose                                                                      |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `campaigns:v1`                                              | One hash with at most 200 private records, guarded by atomic revision and capacity checks |
| `report:v2:<digest>`                                        | Aggregate reports with a 30-second expiry                                                 |
| `insights:v1:<digest>`                                      | Aggregate-only AI result cache                                                            |
| `insight-lock:<digest>`, `insight-quota`, `insight-refresh` | Expiring generation coordination and rate counters                                        |

No additional service is required. The new optional sample floor uses the existing server
configuration. The Vercel analytics function retains its 25-second limit, requests use a
20-second overall deadline, and the Gemini call has a 12-second bound within that deadline.
Polling is off by default to limit shared Upstash bandwidth and command use. Analytics and the
public AI assistant share the existing Upstash and Gemini service quotas. High-volume exact
reporting is constrained by the prior ingestion ceiling and deployment resources.
[Vercel function limits](https://vercel.com/docs/functions/limitations)

### Tests and troubleshooting

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`.
The browser suite uses a fixture authentication store and synthetic traffic. The Redis suite
uses a temporary local Redis instance when the binaries are available. Campaign and AI tests
exercise the same server actions without contacting Gemini or writing to production.

| Symptom                 | Check                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| Sign-in unavailable     | Check the existing analytics password verifier, session secret and Upstash settings in Vercel.                  |
| No activity             | Check the date range, collection status and browser exclusion in Settings.                                      |
| Missing campaign events | Check the copied link, registered campaign ID and its selected date range. Eligibility and consent still apply. |
| Insufficient AI sample  | Use a longer retained date range or review the factual report.                                                  |
| Redis timeout or quota  | Narrow the range, switch off automatic refresh and review Upstash and Vercel metrics.                           |

To roll back, promote the previous Vercel production deployment or revert the feature commit on
main. Existing analytics events use the same indexes and continue to expire by retention. Campaign
metadata remains in its bounded Redis catalog for redeployment. Insights and report caches expire
automatically. See the collection documentation for privacy configuration and the isolated production
probe. [Analytics architecture](ANALYTICS_ARCHITECTURE.md)
