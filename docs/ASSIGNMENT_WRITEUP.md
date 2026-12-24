# Sales Pipeline — Assignment write-up

[Live application](https://sales-pipeline-two.vercel.app/) · [Source code](https://github.com/KirtthigaManoharan/sales-pipeline) · [Test evidence](TEST_REPORT.md)

## 1. What I built and why

I built a single-screen sales workspace with Vue 3, TypeScript and Pinia. It starts with **50,000 deals, 20 salespeople and seven stages**, including 12,000 New Leads and 10,000 Contacted deals. Users can find their next task, edit stages or follow-up dates, move thousands of records, recover failed saves and see teammates' changes. I prioritized the core workflows over login, additional pages or a real backend.

## 2. Key UX decisions and alternatives

| Decision | Why I chose it |
|---|---|
| **Table over Kanban board** | A board gives a visual stage overview but thousands of cards in one column make scanning, comparing values and selecting deals difficult. A compact table supports these tasks; summary cards retain the stage overview. |
| **Pagination over infinite scrolling** | Known result counts, stable navigation and page/global selection are useful to keyboard users and to people processing large batches. Default 100 rows, maximum 200 rendered at once. |
| **Personal work queues** | My Deals locks to the current salesperson. Due Today and Overdue default to that person but allow owner overrides. A simulated user picker replaces login. Search and filters identify the right deal quickly. |
| **Explicit bulk confirmation** | Selection uses deal IDs across pages, not only visible rows. Users review the count and destination without leaving the current screen; progress and a saved/failed/skipped summary make large operations understandable. Won/Lost are protected; reopening is explicit. |
| **Optimistic single saves and stable views** | Showing the requested value immediately feels responsive. The saving state and failure recovery prevent false confidence. Teammate updates change values but do not unexpectedly move rows. |

## 3. How I handled scale, failures and concurrent edits

The fake API uses **IndexedDB** for persistence and transactions instead of volatile memory or synchronous localStorage. Pinia holds an ID-keyed, shallow-reactive map, a filtered/sorted list of IDs, and separate pending/failed changes. Search is debounced by 300 ms. Bulk updates are split into 500-record batches with up to three batches in flight.

```mermaid
flowchart LR
    A["50,000 records"] --> B["Filter / sort IDs"]
    B --> C["Render 25–200 rows"]
    B --> D["Select across pages"]
    D --> E["500-record batches<br/>At most 3 in flight"]
```

The network simulator defaults to 300–1,500 ms latency and 10% save failures. The settings can reproduce slow, reliable, all-fail or one-shot-failure scenarios. For a single edit, the optimistic value is separate from the last confirmed deal. On failure, the pending value is removed and the request remains visible in Save issues. Only failed items need retrying after a partial bulk failure.

```mermaid
flowchart TD
    A["Edit deal at version 7<br/>Show Saving"] --> B["Fake API + transaction"]
    B --> C{"Result"}
    C -->|"Commit"| D["Version 8<br/>Saved + publish"]
    C -->|"Network/storage failure"| E["Restore confirmed value<br/>Retry / discard"]
    C -->|"Version mismatch"| F["Show latest vs requested change"]
    F --> G["Keep latest"]
    F --> H["Apply my change<br/>Check reviewed version again"]
    H --> B
```

A deal's expected version is checked inside the same read/write transaction as its update. Two competing requests cannot silently overwrite each other. Keep latest accepts the committed record; Apply my change attempts only the originally requested fields against the version the user reviewed. Newer conflicts still require review. Date-only edits cannot undo another salesperson's stage change.

BroadcastChannel shares successful commits with other same-origin tabs. Newer versions are accepted; out-of-order older events are ignored. The table keeps its current membership/order until the user chooses Refresh view. Keyboard selectors use Reka UI; semantic controls, focus handling, skip links and accessible feedback support the keyboard-first workflow.

## 4. Evidence, trade-offs and next steps

The earlier hosted smoke test confirmed 50,000 deals, a 200-row page, global selection of 50,000, and a 2,537-deal bulk operation completing in about 5.8 seconds under reliable settings. One forced failure in a 25-deal batch was isolated and retried. Two same-origin tabs demonstrated synchronization and conflict resolution. The latest source passed 40 unit/integration tests, type-check and build. A separate 50,000-record service probe issued 20 simultaneous simulated actor requests: one commit and 19 conflicts on a shared deal; 20 commits on distinct deals. See the report for the remaining final browser checks. Earlier measurements predate the revised closed-stage rules.

**Limitations:** the simulator is shared only across same-origin tabs in a browser profile, not independent devices. All records are loaded into memory, and pending changes are not a durable offline queue. The same-profile test is not a production multi-client load test.

With more time, I would introduce a shared backend, server-side filtering/pagination, asynchronous resumable bulk jobs, idempotent writes and reconnect-safe server push. I would expand browser/accessibility testing and repeat performance measurements on representative hardware. I would preserve the same no-surprise save and collaboration experience.
