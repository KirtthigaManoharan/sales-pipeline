  # Sales Pipeline

A single-screen workspace for a sales team to find the right deals, update their stages, move thousands at once, and collaborate without losing changes.

**[Live application](https://sales-pipeline-two.vercel.app/)** · **[Source repository](https://github.com/KirtthigaManoharan/sales-pipeline)** · [Assignment write-up](docs/ASSIGNMENT_WRITEUP.md) · [Test and performance report](docs/TEST_REPORT.md)

| Dataset | Salespeople | Initial pipeline stages | Maximum table rows | Default save simulation |
|---:|---:|---:|---:|---|
| **50,000 deals** | **20** | **7** | **200** | **300–1,500 ms / 10% failure** |

## 1. Getting started

Requires Node.js **22.18+ (22.x)** or **24.12+**, and npm.

```bash
git clone https://github.com/KirtthigaManoharan/sales-pipeline.git
cd sales-pipeline
npm ci
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). After the one-time installation, **`npm run dev` is the single command to start the app**.

No backend, API keys, login or environment variables are required. On the first visit, the app generates and stores 50,000 synthetic deals in IndexedDB. An initialization loader is shown; later visits reuse the saved records. The hosted app uses Vercel; the production build is generated in `dist/`.

## 2. How to use the application

| Need | How it works |
|---|---|
| Find work for today | Choose a salesperson in the header. Use **My Deals**, **Due Today** or **Overdue**. The owner is locked in My Deals; Due Today/Overdue default to the selected salesperson and allow an override. |
| Find a specific deal | Search by deal details, combine stage/owner/date filters and sort the table. Stage summary cards provide an overview. |
| Change a single deal | Select its new stage directly in the row, or edit its next follow-up date. An immediate Saving state is followed by confirmation or actionable failure. |
| Move many deals | Select rows or the current page, then **Select all matching deals** if needed. Choose the target stage, review the count, and confirm. No navigation to another stage is required. |
| Recover a failed save | The row returns to its last confirmed state. Retry or discard an unsaved request, or inspect it in **Save issues** even when the deal is on another page. |
| Collaborate without disruption | Teammate changes update visible values in place. Use **Refresh view** when ready to recalculate the filters and row order. |
| Resolve simultaneous edits | Review the competing change: **Keep latest** or **Apply my change**. A stale update cannot silently overwrite the latest saved deal. |

Closed deals (Won/Lost) are protected against accidental movement, including bulk operations. Explicitly **Reopen** an individual closed deal to Negotiation. Successful edits update the last-modified timestamp; closing a deal clears its follow-up date. Deal values are displayed in INR and include licence quantities.

### Keyboard access

- Tab / Shift+Tab to move between controls; Space to select checkboxes.
- Enter, arrow keys and Escape to use dropdowns; Enter to activate buttons.
- Skip links jump to key work areas; dialogs contain focus and restore it on close.
- Visible focus indicators, semantic controls, accessible names and live status announcements support keyboard users.

## 3. Dataset and scale

The initial distribution is deterministic and includes two stages with at least 10,000 deals. Stage counts change as deals are moved; the total stays 50,000.

| New Lead | Contacted | Demo Done | Proposal Sent | Negotiation | Won | Lost | Total |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 12,000 | 10,000 | 8,000 | 7,000 | 6,000 | 4,000 | 3,000 | **50,000** |

```mermaid
flowchart LR
    A["50,000 records<br/>Loaded once into an ID-keyed Map"] --> B["Filter and sort<br/>Matching deal IDs"]
    B --> C["Page slice<br/>25 / 50 / 100 / 200"]
    C --> D["Render at most 200 rows"]
    B --> E["Select all matching IDs<br/>Across pages"]
    E --> F["Bulk batches<br/>500 deals, up to 3 in flight"]
```

The default page contains 100 rows. Debounced search (300 ms) avoids recomputing on every keystroke. Shallow reactive collections and ID-based selection reduce unnecessary reactivity and object duplication. All records are held in browser memory; this is **client-side pagination**, not server pagination.

## 4. Architecture

```mermaid
flowchart TD
    UI["Vue UI<br/>Table, filters, work queues, feedback"] <-->|"State + actions"| STORE["Pinia<br/>Confirmed records, pending changes, stable view"]
    STORE --> API["Fake API<br/>Validation, simulated delay and save failures"]
    API --> DB["IndexedDB (idb)<br/>Version-checked read/write transaction"]
    DB -->|"Commit"| API
    API -->|"Successful changes only"| BUS["BroadcastChannel"]
    BUS -->|"Newer versions"| STORE
    BUS --> OTHER["Other same-origin tab(s)"]
    SIM["Teammate simulator<br/>19 possible other identities"] -->|"Version-checked update"| DB
    SIM -->|"Committed changes"| BUS
```

| Layer | Responsibility |
|---|---|
| Vue 3 + TypeScript + Vite | Typed data contracts and a single responsive screen |
| Pinia | Shared application state, selection, filter view, pending saves, failures and conflict handling |
| IndexedDB + idb | Persistent browser storage, atomic version checks and commit confirmation |
| Mock API + network simulator | A controllable, asynchronous service boundary without a server |
| BroadcastChannel | Notify other tabs when records have successfully committed |
| Reka UI | Reusable, keyboard-operable custom selects |
| Vitest + fake-indexeddb / Playwright | Unit/integration checks and browser journeys |

Main source directories:

```text
src/
  components/    UI, table, dialogs, simulation controls
  stores/        pipeline, user and simulation state
  services/      database, mock API, network and live sync
  types/         deal, user, API and filter contracts
  constants/     dataset and performance settings
  utils/         generators, filters, business rules
  tests/         unit and integration tests
e2e/             browser tests
docs/            assignment write-up and test evidence
```

**Why these choices?** A table is easier than a board for scanning thousands of deals, comparing values and bulk selection. Pagination makes position, result counts and keyboard navigation predictable. IndexedDB provides persistent, asynchronous, transactional storage; in-memory data alone is lost on reload, while localStorage would require synchronous serialization of large objects. BroadcastChannel supplies the local equivalent of a server-push event channel. Pinia fits Vue's state model. No real backend was required.

## 5. Simulation settings

Open the settings icon in the header.

| Preset | Delay | Save failure probability |
|---|---:|---:|
| Default | 300–1,500 ms | 10% |
| Reliable | 300 ms | 0% |
| Slow | 1,500–3,000 ms | 10% |
| All saves fail | 300–1,500 ms | 100% |

Custom delay/failure settings are available. **Fail next save** reproduces one failure without randomness. Read requests incur latency but are not subject to the simulated save-failure rate. Enable/pause automatic teammate activity, adjust its interval, or simulate an update on a specific active deal.

**Suggested quick demo:** choose Reliable → Fail next save → change an active deal → observe rollback → retry. Open a second tab and edit the same deal under a slow reliable setting to observe conflict handling. Use Refresh view to reconcile the stable list.

## 6. Validation

```bash
npm run type-check
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite starts the local production preview. On PowerShell, to run against the hosted deployment instead:

```powershell
$env:PIPELINE_URL = "https://sales-pipeline-two.vercel.app/"
npm run test:e2e
Remove-Item Env:PIPELINE_URL
```

See the [test report](docs/TEST_REPORT.md) for actual observations, timing methodology, and what remains unverified on the final browser build.

## 7. Scope and limitations

- This is a **frontend-only simulation**. Same-origin tabs within the same browser profile share IndexedDB and receive live updates. Independent browsers, profiles or devices do not share data. The other salespeople are simulated identities; the user selector is not authentication.
- Pending changes and unresolved issues live in memory; they are not a durable offline queue. Reloading preserves committed changes, not all UI state.
- Initial loading includes seeding and reading the complete dataset. The app bounds rendered rows, but does not implement a server query API or background worker for filtering.
- A real production implementation would use a shared database, server-side query pagination, asynchronous bulk jobs, authenticated users, idempotent mutations and reconnect-safe server-pushed updates.

