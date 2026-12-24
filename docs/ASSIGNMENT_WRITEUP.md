Sales Pipeline — Frontend Assignment
Kirtthiga Manoharan

Live application · Source repository
What I built and why
I built a single-screen sales pipeline in Vue 3 and TypeScript, using Pinia for state and IndexedDB for a persistent fake API. It starts with 50,000 synthetic deals owned by 20 salespeople across seven stages. The interface provides a pipeline summary, a paginated table, filters for actionable work, inline stage movement, bulk operations and explicit save feedback.

The assignment describes five related problems: deciding what to work on, unreliable saves, disruptive teammate changes, moving thousands of records, and keyboard accessibility. I prioritized these workflows over extra pages or features.
Key UX and engineering decisions
A table instead of a Kanban board. A board makes stages visually intuitive at low volume, but columns containing thousands of cards make scanning, comparing and selecting records difficult. A compact table preserves comparable columns and allows global filtering, sorting and bulk selection. Stage summary cards retain an overview of the pipeline.

Work queues and identity. All Deals, My Deals, Due Today and Overdue make the next action discoverable. The salesperson switcher provides a simulated identity without building login. Stage, owner and search filters support narrower tasks.

Pagination instead of infinite scrolling. Predictable pages, a known result count and first/last navigation support large datasets and keyboard users. The default page renders 100 rows, with at most 200 per page. Normalized deals keyed by ID avoid duplicating the entire dataset for each view; selections use IDs. Search is debounced. Select-all can cover the full matching result set, not only the visible page.

Bulk actions with guardrails. Users choose a target stage, see how many deals are selected and confirm before changing them. Bounded batches avoid issuing thousands of independent saves at once. Progress and final results distinguish saved, failed and skipped records. Failed items can be retried independently.
Handling unreliable saves and collaboration
The fake API simulates 300–1,500 ms save latency and a 10% default failure rate. Its settings include deterministic failures, latency controls and simulated teammate activity.

For an individual save, the interface immediately displays the requested stage with a saving indicator. The optimistic value is separate from the confirmed record. A failed request restores the confirmed value and leaves a visible retry action. A bulk request handles individual results so a partial failure never implies that all records were saved.

Each deal has a version. The fake API validates the expected version inside the IndexedDB write transaction. Competing writes cannot silently overwrite a newer committed version. A conflict compares the latest saved stage with the requested stage and allows Keep latest or Apply my change, which attempts a version-checked save again.

BroadcastChannel distributes committed changes across same-origin tabs. Values update in place, but changes do not automatically remove or reorder the current rows. A refresh indicator lets the salesperson decide when to reconcile filtering and sorting. This intentionally trades instant reordering for a stable working view.

The interface supports keyboard-operated selectors, semantic selection controls, focus indicators, skip links and confirmation dialogs. The custom select uses Reka UI rather than recreating a keyboard interaction pattern from scratch.
Evidence, limitations and next steps
Hosted validation confirmed 50,000 deals, a maximum tested page of 200 rendered rows, selection of all 50,000, and a 2,537-record bulk operation (2,374 saved, 163 skipped, zero failures with reliable settings). A deterministic 25-record test produced 24 successes and one failed save, which succeeded on retry. Concurrent two-tab edits produced an explicit conflict rather than a silent overwrite. Both resolution choices and the stable filtered-view behavior were verified.

This is deliberately a browser-local simulation: independent devices or profiles do not share IndexedDB, and twenty real independent clients were not load-tested. In-memory pending state is not a durable offline queue. The full test and performance report describes the measurement scope.

With more time, I would add a real server-side paginated/query API, a durable asynchronous bulk-job model, server-pushed updates, idempotent mutations, reconnect reconciliation, and a broader accessibility/performance regression suite. The priority would be preserving the same user experience under real distributed concurrency, not adding more screens.
