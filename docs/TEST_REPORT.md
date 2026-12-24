Sales Pipeline — Test and Performance Report
Test date: 23 December 2026
Application: https://sales-pipeline-two.vercel.app/
Repository: https://github.com/KirtthigaManoharan/sales-pipeline
Environment: Remote Chromium browser, deployed application, fresh browser dataset at the beginning; two same-origin tabs for concurrency. Test records are synthetic and isolated to the test browser profile.

1. Hosted functional validation (actual observations)
   ID Scenario Observed result Status
   F01 Initial dataset Exactly 50,000 deals; stage counts 12,000 / 10,000 / 8,000 / 7,000 / 6,000 / 4,000 / 3,000 PASS
   F02 My Deals Priya Sharma: 2,537 matching records; all 100 visible rows belonged to Priya PASS
   F03 Due Today / Overdue 602 and 19,080 matching records respectively; observed visible records in open stages PASS
   F04 Stage and owner combined New Lead: 12,000; New Lead + Priya: 583; clear filters restored 50,000 PASS
   F05 Exact ID search deal-08378 returned one matching deal PASS
   F06 Pagination and DOM bounds Default 100 rows, 500 pages; 200 rows, 250 pages; last page showed 49,801–50,000 PASS
   F07 Global selection and cancel Selected all 50,000 matching deals; confirmation displayed 50,000; cancel left selection intact without a move PASS
   F08 Optimistic single update, forced failure Stage showed Contacted/Saving, then restored New Lead; visible Save failed and Retry PASS
   F09 Single retry Retried the failed request; Contacted became Saved PASS
   F10 Large bulk move, reliable 300 ms / 0% 2,537 selected; 2,374 saved, 163 skipped, 0 failed; Lost increased from 3,000 to 5,374 PASS
   F11 Partial bulk failure 25 New Lead deals selected; forced one failure: 24 saved, 1 failed, 0 skipped PASS
   F12 Retry failed bulk subset Retried exactly 1 failed save; 1 saved, 0 failed, 0 skipped PASS
   F13 Shared persistence Newly opened second same-origin tab showed persisted Contacted stage and Lost count 5,374 PASS
   F14 Live synchronization Tab 1 moved the searched deal to Demo Done; tab 2 showed Demo Done without reload PASS
   F15 Concurrent stale write With 3,000 ms fixed delay and 0% failures, two competing requests submitted; one saved, the other showed one conflict PASS
   F16 Keep latest Conflict dialog showed requested Proposal Sent (v3) vs committed Negotiation (v4); Keep latest retained Negotiation and cleared issue PASS
   F17 Apply my change Second collision showed requested Won (v4) vs current Contacted (v5); Apply my change saved Won and propagated to the other tab PASS
   F18 Stable filtered view Tab 1 filtered by Won; tab 2 changed matching deal to Contacted; row remained visible until Refresh view, then result count became zero PASS
   F19 Keyboard stage filter Enter opened list, End focused Lost, ArrowUp + Enter selected Won PASS
   F20 Simulation settings Reliable preset, custom 3,000 ms delay, forced single failure and default preset restoration worked PASS
   These are actual targeted browser checks, not results from a complete automated regression suite. Conflict checks used two independent editing tabs within the same browser profile (both initially identified as Priya). They validate version protection, not an independent-device server load test.
2. Measured scale and timing observations
   Metric Observed result Measurement notes
   Initial record count 50,000 UI count and seven stage summaries
   Default rendered deal rows 100 DOM count of table body rows; 0.2% of full dataset
   Largest tested page 200 rows DOM count; 0.4% of full dataset
   Select-all capacity 50,000 Selected count + confirmation; full 50,000 write was not executed
   Bulk execution 2,374 committed out of 2,537 selected Completion visible within ~5.8 seconds from confirmation; wall-clock browser automation observation, including measurement overhead
   Cross-tab single sync ~1.13 seconds From initiating UI interaction to updated stage visible in other tab; reliable 300 ms simulated API, includes automation overhead
   Cold start ~14.6 seconds upper observation From navigation until first observation confirming all 50,000 visible; includes remote browser and inter-observation overhead; not a controlled page-load benchmark
   The initial seed and normal reload are different workloads; record both separately. The bulk test uses a reliable preset rather than default 10% random failure so it measures large-batch behavior without random error noise. These exploratory measurements are not p50/p95, frame-rate, memory, throughput or production SLA claims. No app-origin errors appeared in the final captured error log sample; unrelated remote-browser extension errors were present. A full console audit remains pending.
3. Outstanding Phase 6 validation
   ID Check How to verify / acceptance
   P01 Current unit tests, type-check, production build Run npx vitest run, npm run type-check, npm run build; capture actual output
   P02 Repeatable cold/warm load, filter, page switch, bulk timings Run the Playwright suite in a clean Chromium context; record environment, raw results and repeat at least three runs
   P03 Default failure distribution and 100% save failure Default 10% should produce a mix over repeated saves; 100% must never persist rejected changes
   P04 Background and targeted teammate simulation Start/pause and target a visible row; verify in-place update, correct author and stopped activity
   P05 Multi-user identity Repeat two-tab conflict after selecting different salesperson identities
   P06 20-tab stress / resource usage Optional same-context stress with 20 tabs; record browser memory, responsiveness and actual outcomes; avoid claiming cross-device capacity
   P07 Keyboard end-to-end Tab/Shift+Tab, Space for select, Enter/Escape dropdowns, dialog focus trapping/restoration and retry/conflict paths
   P08 Boundary and selection cases Empty search, no results, last page with fewer rows, select across pages, filter changes clearing/pruning selection, same-stage move, double submission prevention
   P09 Refresh/persistence and interruptions Reload saved records; verify behavior when reload occurs during pending save and when storage initialization fails
   P10 Edge/Firefox and narrow viewport Test critical workflows; note actual browser versions and known limitations
   P11 Submission branding "Browser tab currently displays ""Vite App""; change document title and default favicon if present, then redeploy"
4. Scope and conclusions
   Core hosted flows were validated with exactly 50,000 deals and a real multi-thousand-record move, deterministic failed saves and concurrent edits. No real server exists: the same-origin tabs share IndexedDB and receive BroadcastChannel messages, while independent devices do not share state. Twenty salespeople are simulated; the two-tab test is not evidence that twenty concurrent independent clients were load-tested.

Update this document with the final local test output and controlled measurements before submission. Keep any remaining checks explicitly marked as not run.
