Sales Pipeline
A Vue-based workspace for a sales team managing 50,000 deals across seven pipeline stages.

Live demo: https://sales-pipeline-two.vercel.app/
Run locally
Prerequisites: Node.js 22.18+ (22.x) or 24.12+ and npm. No backend, API keys, account or environment variables are needed.
git clone https://github.com/KirtthigaManoharan/sales-pipeline.git
cd sales-pipeline
npm ci
npm run dev
Open the URL printed by Vite (normally http://localhost:5173). After dependency installation, npm run dev is the single command to start the application. The first visit seeds the browser database with 50,000 synthetic deals; allow initialization to finish before interacting.
npm run type-check
npm run build
npx vitest run
npm run preview
The production build is in dist/. The hosted version is deployed to Vercel.
How to use
- Choose a simulated salesperson in the header (no authentication).
- Use My Deals, Due Today or Overdue to find work; combine stage, owner, search and advanced filters.
- Change a deal's stage inline, or select rows across pages. Use Select all matching deals for a large operation, choose its destination and confirm.
- Review failures, retry the failed items, or explicitly resolve concurrent edit conflicts.
- Live changes update values in place. Refresh view reapplies the current filters and sorting when convenient.
- Use the settings icon to control the fake network, force a failed save, and simulate teammate activity. For a deterministic demonstration, select the reliable preset and then Fail next save.
Architecture
Vue components (table, summaries, filters, dialogs)
                  |
                  v
Pinia stores (confirmed deals, pending changes, stable view, selection)
                  |
                  v
Fake API (validation, latency, failures, bulk results)
                  |
                  v
IndexedDB / idb (persistent data + version-checked transactions)
                  |
                  v
BroadcastChannel (committed changes to same-origin tabs)
                  |
                  v
Pinia reconciles incoming versions
- Large dataset: a generated dataset of exactly 50,000 deals, with 20 synthetic salespeople. Records are normalized by ID in a shallow-reactive map; selection uses IDs. Filters operate on the dataset, while pagination renders only the current 25, 50, 100 or 200 rows (default 100). Search is debounced.
- Reliable updates: optimistic changes are kept separate from confirmed records. The UI marks pending saves, restores the confirmed stage after failure, and makes the failure actionable. Bulk work uses batches with bounded concurrency and reports individual success, failure and skipped counts.
- Concurrent edits: the fake API checks the expected version in the same IndexedDB read/write transaction as the change. A stale request returns the latest committed deal instead of silently overwriting it. Conflict resolution lets the user keep the latest version or explicitly attempt a new save.
- Stable collaboration: committed updates are sent through BroadcastChannel. Newer versions update displayed values without automatically reordering or removing the current rows. A user-controlled refresh reapplies the view.
- Accessibility: semantic table controls, clear labels, keyboard-operable dropdowns and dialogs, visible focus and skip links.
- Why table instead of board: a board is useful for a small pipeline but a table with pagination, focused work queues and global selection better supports dense data and bulk operations at this scale.
Simulation model and limitations
The default save delay is 300–1,500 ms with a 10% simulated failure rate. Presets and adjustable controls make failures reproducible. Background activity represents other salespeople. IndexedDB and BroadcastChannel share data between same-origin tabs within one browser profile; independent browser profiles or devices have separate datasets. The app deliberately has no real backend, authentication, real server push or cross-device synchronization. Reloading retains committed records, but in-memory UI state is not a durable offline queue.
Validation
See [Test and performance report](docs/TEST_REPORT.md) for measured hosted smoke-test results, scope and outstanding checks.
See [Assignment write-up](docs/ASSIGNMENT_WRITEUP.md) for the product decisions and trade-offs.