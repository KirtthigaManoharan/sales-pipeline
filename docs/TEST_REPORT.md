# Sales Pipeline — Test and performance report

**Report date:** 24 December 2026  
[Live application](https://sales-pipeline-two.vercel.app/) · [Source repository](https://github.com/KirtthigaManoharan/sales-pipeline)

## Executive summary

| Requirement | Evidence | Outcome |
|---|---|---|
| At least 50,000 deals | Latest generator tests; hosted UI count | **50,000 verified** |
| Single and multi-deal updates | Earlier hosted save, bulk and retry flows; latest business-rule integration tests | **Verified within tested scope** |
| Slow and unreliable saves | Network simulation tests and deterministic hosted failure/retry | **Verified within tested scope** |
| Concurrent edits | Earlier two-tab browser test; latest 20-actor service probe | **Version protection verified** |
| Keyboard operation | Earlier hosted stage-filter interaction; final keyboard browser scenarios defined | **Partial browser verification** |

**Release distinction:** browser measurements below come from the 23 December hosted build, before closed-stage guardrails, licence quantities, owner-default refinements, editable follow-ups and the final dropdown changes. Latest-source automated checks and the concurrent-service probe were run on 24 December against the revised workspace copy. Final local/deployed browser regression is not represented as a completed test.

## 1. Environment and method

| Test layer | Environment | Purpose |
|---|---|---|
| Hosted smoke tests, 23 Dec | Remote Chromium, deployed app, fresh synthetic data; two tabs in one browser profile | User-visible behavior and exploratory timings |
| Latest-source unit/integration, 24 Dec | Linux workspace, Node 24.24.0, npm 11.21.3, Vitest 5.1.2; fake-indexeddb for DB integration | Dataset, simulator, store and transaction correctness |
| Latest-source build, 24 Dec | Vue TypeScript checker and Vite 8.4.5, supplied lockfile | Type validity and production bundling |
| Additional service concurrency probe, 24 Dec | Same workspace and fake-indexeddb; 50,000 seeded deals, 20 simulated actor IDs | Simultaneous version-checked API calls, not independent browser clients |

The source snapshot includes the final shared dropdown changes; the final Git commit and deployment are not independently verified here. For UI timing measurements use a clean profile, consistent network preset and repeatable interactions. Do not compare timing values that measure different workloads.

## 2. Latest source validation (actual)

| Check | Result | Evidence |
|---|---|---|
| Dataset generator | **12/12 pass** | Exactly 50,000 deals, 20 owners, unique IDs, stage distribution, reproducibility, valid dates and positive licence counts |
| Network simulator | **17/17 pass** | Default delay/rate, settings validation, 0% and 100%, probability behavior, one-shot save failure, reads unaffected by save-failure setting |
| Deal changes and work queues | **11/11 pass** | Persistence/migration, version conflicts, closed-stage protection, reopen, follow-up edits, retry rollback and owner defaults |
| **Combined unit/integration suite** | **40/40 pass** | 3 files; Vitest reported 1.15 seconds |
| TypeScript | **Pass** | `npm run type-check` |
| Production build | **Pass** | Vite bundling 756 ms; main JS 279.83 kB / 90.11 kB gzip; CSS 45.23 kB / 8.57 kB gzip |
| Playwright discovery | **5 tests discovered** | `npx playwright test --list` |
| Final browser regression | **Not run in workspace** | Playwright Chromium binary unavailable; earlier installation attempt blocked by HTTP 403. Run on the local machine with Chromium installed. |

Build speed and transferred bundle size are build metrics, not browser responsiveness measurements.

### Initial stage distribution — mandatory scale check

```mermaid
pie showData
    title Exactly 50,000 seeded deals
    "New Lead" : 12000
    "Contacted" : 10000
    "Demo Done" : 8000
    "Proposal Sent" : 7000
    "Negotiation" : 6000
    "Won" : 4000
    "Lost" : 3000
```

The generator asserts the exact count and distribution. This was also observed in the earlier hosted UI. The seeded records are not merely placeholder counters.

## 3. Hosted functional checks — actual observations, earlier build

The following targeted smoke checks passed on 23 December. They are historical evidence, not a claim that the revised browser build passed every flow.

| ID | Scenario | Observed result | Status |
|---|---|---|---|
| F01 | Initial dataset | 50,000 deals, all seven stage counts correct | Pass |
| F02 | My Deals | Priya Sharma: 2,537 matches; all 100 visible rows belonged to Priya | Pass |
| F03 | Work queues | Due Today 602; Overdue 19,080 on that version/date; observed open deals | Pass |
| F04 | Combined filters | New Lead 12,000; New Lead + Priya 583; clear restored 50,000 | Pass |
| F05 | Exact search | deal-08378 returned one result | Pass |
| F06 | Pagination | 100 rows/500 pages; 200 rows/250 pages; last page 49,801–50,000 | Pass |
| F07 | Select all and cancel | All 50,000 selected; cancellation preserved selection and made no move | Pass |
| F08 | Failed single update | Optimistic Contacted/Saving restored New Lead; Save failed and Retry visible | Pass |
| F09 | Single retry | Contacted confirmed as Saved | Pass |
| F10 | Large bulk move | 2,537 selected; 2,374 saved, 163 skipped, 0 failed with reliable settings | Pass |
| F11 | Partial failure | 25 selected; 24 saved, 1 forced failure | Pass |
| F12 | Retry failed bulk subset | Retried only 1 failed item; 1 saved, 0 failed | Pass |
| F13 | Persistence | New same-origin tab showed committed stage and Lost total of 5,374 | Pass |
| F14 | Live synchronization | Update in tab 1 appeared in tab 2 without reload | Pass |
| F15 | Competing saves | Fixed 3,000 ms latency, 0% failure: one save, one conflict | Pass |
| F16 | Keep latest | Retained committed Negotiation and cleared the issue | Pass |
| F17 | Apply my change | Applied requested Won against reviewed latest version; other tab updated | Pass |
| F18 | Stable view | A row no longer matching Won stayed visible until Refresh view; then removed | Pass |
| F19 | Keyboard stage filter | Enter, End, ArrowUp, Enter selected Won | Pass |
| F20 | Simulation controls | Reliable/custom delay/forced failure/default settings worked | Pass |

F03 counts vary with the date and the revised owner defaults. F10/F13 reflect the earlier closed-stage rules. F18 used a transition that now requires explicit reopening. Do not use those old expected values unchanged for the final release.

## 4. Scale and performance — measured, not estimated

| Metric | Earlier hosted result | Measurement scope |
|---|---:|---|
| Total dataset | **50,000 deals** | UI counts and stage summaries |
| Default table rows | **100** | DOM count; 0.2% of dataset |
| Maximum tested page | **200** | DOM count; 0.4% of dataset |
| Global selection | **50,000 IDs** | Selection and confirmation; full 50,000-record write was not executed |
| Large bulk operation | **~5.8 s** | From confirmation to completed UI summary; 2,374 committed of 2,537 selected; Reliable 300 ms / 0% failure |
| Single cross-tab update | **~1.13 s** | Interaction to visible result in other tab; Reliable 300 ms / 0%; includes observation overhead |
| Cold first observation | **~14.6 s** | Navigation until first observed complete table; includes seeding and automation/observation overhead |

**Interpretation:** the table's DOM is bounded independently of the dataset size. The initial seed is an expensive one-off operation; it must not be described as instant. These are exploratory, single-run wall-clock observations, not controlled p50/p95 metrics, FPS, memory measurements or production SLAs. A reload and first visit measure different workloads. No app-origin errors appeared in the previously captured console sample; a full final console audit remains pending.

### Current bulk expectations (not measured browser results)

The latest seed tests verify Priya has **2,537 deals: 2,175 active and 362 closed**. With a fresh database, Reliable settings and no competing edits, moving all of Priya's deals to Lost is expected to produce **2,175 saved, 362 skipped, 0 failed**. This is the updated Playwright assertion, not the older 2,374-save measurement. A forced failure on 25 eligible records is expected to report 24 saved, 1 failed, then retry only that failed record.

## 5. Concurrency — actual results and scope

### 5.1 Two-tab browser check (23 December)

```mermaid
sequenceDiagram
    participant A as Tab A
    participant D as Shared IndexedDB
    participant B as Tab B
    A->>D: Save expected version 3
    B->>D: Save expected version 3
    D-->>A: Commit version 4
    D-->>B: Conflict + current version 4
    A-->>B: Committed update via BroadcastChannel
    Note over B: Keep latest OR review and apply change
```

Both tabs submitted changes to the same deal before the first request completed. One committed, the stale request returned a conflict, and the UI offered both resolution choices. The first successful write can come from either tab; the diagram illustrates one possible ordering.

### 5.2 Additional 20-actor service probe (24 December)

I additionally ran an isolated test using the exact revised fake API and fake-indexeddb. The probe seeded **50,000 deals / 20 users**, set fixed 300 ms latency and 0% failure, then issued 20 simultaneous requests using different actor IDs via Promise.all. All asserted outcomes passed.

| Scenario | Concurrent requests | Committed | Conflicts | Final state |
|---|---:|---:|---:|---|
| Same active deal, same expected version (1) | 20 | **1** | **19** | Version 2, exactly one committed update |
| 20 different active deals, expected version 1 each | 20 | **20** | **0** | All persisted at version 2 and Contacted |

The separate probe passed **1/1 test** (Vitest reported 3.09 s including data seeding, setup and both scenarios). It is not part of the 40-test repository suite. This verifies contention and independent writes at the simulated API/storage layer. **It does not establish 20 real tabs, 20 independent devices, production throughput or a browser performance SLA.** The same-profile browser result remains two tabs.

Reproduction method: initialize the database; assert deal/user counts; take 21 New Lead records; set 300/300 ms and 0% failures; call `updateStage` concurrently with `expectedVersion: 1` using user-1 through user-20 (first on one record, then on the other 20 distinct records). Count responses and read committed versions back from storage. The first group must produce 1 success and 19 CONFLICT errors; the second must produce 20 successes.

<details>
<summary>Optional: reproduce the isolated 20-actor service probe</summary>

To rerun this additional probe without changing the submitted application, temporarily save this as `src/tests/concurrency-report-probe.spec.ts`, execute `npx vitest run src/tests/concurrency-report-probe.spec.ts`, and remove the temporary test afterward. The test uses fake-indexeddb, not the real browser's persisted data.

```ts
import 'fake-indexeddb/auto';
import { afterAll, expect, it } from 'vitest';
import {
  getDatabase,
  getDealById,
  initializeDatabase,
} from '../services/database';
import {
  setNetworkConfig,
  resetNetworkConfig,
} from '../services/networkSimulator';
import { updateStage } from '../services/mockApi';
import { closeLiveSync } from '../services/liveSync';

it('20 concurrent simulated actors', async () => {
  await initializeDatabase();
  const db = await getDatabase();
  expect(await db.count('deals')).toBe(50_000);
  expect(await db.count('users')).toBe(20);
  setNetworkConfig({ minDelay: 300, maxDelay: 300, failureRate: 0 });

  const active = (await db.getAll('deals'))
    .filter(deal => deal.stage === 'New Lead')
    .slice(0, 21);
  expect(active).toHaveLength(21);
  const actors = Array.from({ length: 20 }, (_, i) => 'user-' + (i + 1));

  const sameDeal = await Promise.all(
    actors.map(updatedBy =>
      updateStage({
        dealId: active[0]!.id,
        stage: 'Contacted',
        expectedVersion: 1,
        updatedBy,
      }),
    ),
  );
  expect(sameDeal.filter(result => result.success)).toHaveLength(1);
  expect(
    sameDeal.filter(result => !result.success && result.error.code === 'CONFLICT'),
  ).toHaveLength(19);
  expect((await getDealById(active[0]!.id))?.version).toBe(2);

  const distinctDeals = await Promise.all(
    actors.map((updatedBy, i) =>
      updateStage({
        dealId: active[i + 1]!.id,
        stage: 'Contacted',
        expectedVersion: 1,
        updatedBy,
      }),
    ),
  );
  expect(distinctDeals.every(result => result.success)).toBe(true);
  const saved = await Promise.all(active.slice(1).map(deal => getDealById(deal.id)));
  expect(saved.every(deal => deal?.version === 2 && deal.stage === 'Contacted')).toBe(true);
}, 30_000);

afterAll(async () => {
  resetNetworkConfig();
  closeLiveSync();
  (await getDatabase()).close();
});
```

</details>

## 6. Final browser regression coverage and acceptance

Five Playwright journeys are defined in `e2e/pipeline.e2e.ts`:

1. 50,000 records, pagination/DOM bounds, filter/search, global selection, keyboard, warm load.
2. Failed single save and retry, multi-thousand bulk op, partial failure and retry; Save issues filter.
3. Same-context synchronization, simultaneous version conflict, both resolution paths.
4. Personal work queues, user/owner defaults, keyboard controls and dialogs; custom bulk selector.
5. Follow-up editing, failure recovery, closed-stage protection, explicit reopen and persistence.

The following tests still require final browser execution or additional manual evidence. Do not mark them passed until the expected result has been observed.

| ID | Final check | Acceptance criteria |
|---|---|---|
| R01 | All 5 Playwright journeys | Complete against final build without failure; retain HTML report and timing logs |
| R02 | Defaults, slow network, 100% failure | Delay settings valid; pending indicator visible; rejected mutations never persist; default 10% is approximate, not exactly every tenth request |
| R03 | Background and targeted simulation | Correct teammate identity; live values update; random activity starts/pauses; targeting an active row works; closed target is rejected |
| R04 | Two different salesperson identities | With reliable slow saves, compare same-deal vs distinct-deal requests; conflict does not overwrite or disappear silently |
| R05 | Keyboard-only flow | Tab/Shift+Tab, Space selection, Enter/arrows/Escape in all dropdowns, modal focus containment/return, retry/conflict flow and skip links |
| R06 | Empty/boundary states | No-result query; clearing filters; last partial page; page-size changes; cross-page selection; select-all count is accurate |
| R07 | Dangerous/double actions | Cancel/confirm; double-click guard; already-in-stage/closed/pending records skipped; stale bulk snapshot cannot silently overwrite |
| R08 | Follow-up/date rules | Date changes update last modified on success; invalid date rejected; close clears date; explicit reopen; date-only conflict preserves newer stage |
| R09 | Persistence/interruptions | Reload committed deals; document behavior on refresh mid-save, storage errors and initialization failure/retry |
| R10 | Current UI and accessibility | Stage, user, owner, bulk and issue filters; menu stacking; focus indicator; status messages; narrow viewport; title/favicon and INR/licence columns |
| R11 | Repeat performance runs | Cold load, warm reload, search, filter, page-size change, last page and bulk elapsed time (at least three consistent runs recommended) |
| R12 | Optional multi-tab/browser stress | Same-profile multiple tabs; measure memory and responsiveness; document tested browser/version; independent devices explicitly out of scope |

## 7. Reproduce the final run

From the repository root:

```bash
npm ci
npm run type-check
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
npx playwright show-report
```

To test Vercel using PowerShell:

```powershell
$env:PIPELINE_URL = "https://sales-pipeline-two.vercel.app/"
npm run test:e2e
Remove-Item Env:PIPELINE_URL
```

Record final commit (`git rev-parse --short HEAD`), date, OS/browser version, test output, and Playwright's measured timing lines. Retain the prior measurements separately; replace only the final regression status with actual results. The Playwright report is generated in `playwright-report/`.

## Conclusion

The mandatory scale is verified by the latest dataset tests and earlier hosted observations. Recovery, transactional version checking, and a bounded table are central to the design. The additional 20-actor probe demonstrated the intended conflict semantics without pretending to be a distributed load test. The final browser execution and controlled performance remeasurement remain the outstanding checks.
