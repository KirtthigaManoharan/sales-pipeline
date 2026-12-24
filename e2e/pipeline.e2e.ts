import { expect, test, type Page } from "@playwright/test";
import { performance } from "node:perf_hooks";

const dealId = "deal-08378";
const stage = (page: Page, value?: string) =>
  page.getByRole("combobox", {
    name: value
      ? new RegExp(`Stage for .* ${dealId}: ${value}$`)
      : new RegExp(`Stage for .* ${dealId}:`),
  });
const showing = (page: Page, text: string) =>
  page
    .getByRole("navigation", { name: "Deals pagination" })
    .getByText(text, { exact: true });

async function openFresh(page: Page) {
  const start = performance.now();
  await page.goto("/");
  await expect(showing(page, "Showing 1–100 of 50,000 deals")).toBeVisible({
    timeout: 60_000,
  });
  console.log(
    "Cold navigation + initialized table (ms):",
    Math.round(performance.now() - start),
  );
}

async function reliable(page: Page, delay?: number, failNext = false) {
  await page.getByRole("button", { name: "Open simulation settings" }).click();
  await page.getByRole("button", { name: "Reliable 300 ms · 0%" }).click();
  if (delay !== undefined) {
    await page
      .getByRole("spinbutton", { name: "Maximum latency (ms)" })
      .fill(String(delay));
    await page
      .getByRole("spinbutton", { name: "Minimum latency (ms)" })
      .fill(String(delay));
    await page.getByRole("button", { name: "Apply network settings" }).click();
  }
  if (failNext)
    await page
      .getByRole("button", { name: "Fail next save", exact: true })
      .click();
  await page.getByRole("button", { name: "Close simulation settings" }).click();
}

async function searchDeal(page: Page) {
  await page.getByRole("textbox", { name: "Search deals" }).fill(dealId);
  await expect(showing(page, "Showing 1–1 of 1 deals")).toBeVisible();
}

async function changeStage(page: Page, destination: string) {
  await stage(page).click();
  await page.getByRole("option", { name: destination, exact: true }).click();
}

async function selectPage(page: Page) {
  await page
    .getByRole("checkbox", { name: "Select all deals on this page" })
    .check();
}

async function chooseBulkStage(
  page: Page,
  destination: string,
  keyboard = false,
) {
  const trigger = page.getByRole("combobox", {
    name: /^Destination stage for selected deals:/,
  });
  if (keyboard) await trigger.press("Enter");
  else await trigger.click();
  const option = page.getByRole("listbox").getByRole("option", {
    name: destination,
    exact: true,
  });
  if (keyboard) await option.press("Enter");
  else await option.click();
  await expect(
    page.getByRole("combobox", {
      name: `Destination stage for selected deals: ${destination}`,
    }),
  ).toBeVisible();
}

async function confirmBulk(page: Page, total: number, destination: string) {
  await chooseBulkStage(page, destination);
  await page
    .getByRole("button", { name: "Move to stage", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", {
      name: `Move ${total.toLocaleString("en-US")} ${total === 1 ? "deal" : "deals"}?`,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm move", exact: true }).click();
}

test("50,000 records, bounded DOM, filters, global selection, keyboard, warm load", async ({
  page,
}) => {
  await openFresh(page);
  await expect(page.locator("tbody tr")).toHaveCount(100);
  let start = performance.now();
  await page
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("200");
  await expect(page.locator("tbody tr")).toHaveCount(200);
  console.log("100 → 200 rows (ms):", Math.round(performance.now() - start));
  start = performance.now();
  await page.getByRole("button", { name: "Last page" }).click();
  await expect(
    showing(page, "Showing 49,801–50,000 of 50,000 deals"),
  ).toBeVisible();
  console.log("Last page (ms):", Math.round(performance.now() - start));
  await page.getByRole("button", { name: "First page" }).click();
  await page
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("100");

  start = performance.now();
  await page.getByRole("button", { name: "My Deals", exact: true }).click();
  await expect(showing(page, "Showing 1–100 of 2,537 deals")).toBeVisible();
  console.log("My Deals filter (ms):", Math.round(performance.now() - start));
  await page.getByRole("button", { name: "All Deals", exact: true }).click();
  await expect(showing(page, "Showing 1–100 of 50,000 deals")).toBeVisible();

  await selectPage(page);
  await page
    .getByRole("button", { name: "Select all 50,000 matching deals" })
    .click();
  await expect(
    page.getByText("50,000 selected", { exact: true }),
  ).toBeVisible();
  await chooseBulkStage(page, "Lost");
  await page
    .getByRole("button", { name: "Move to stage", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Move 50,000 deals?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByText("50,000 selected", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();

  const filter = page.getByRole("combobox", {
    name: "Filter by stage: All stages",
  });
  await filter.press("Enter");
  await page
    .getByRole("option", { name: "All stages", exact: true })
    .press("End");
  await page
    .getByRole("option", { name: "Lost", exact: true })
    .press("ArrowUp");
  await page.getByRole("option", { name: "Won", exact: true }).press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Filter by stage: Won" }),
  ).toBeVisible();
  await expect(showing(page, "Showing 1–100 of 4,000 deals")).toBeVisible();
  await page.getByRole("button", { name: "Clear all", exact: true }).click();

  start = performance.now();
  await searchDeal(page);
  console.log(
    "Debounced exact ID search (ms):",
    Math.round(performance.now() - start),
  );
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  start = performance.now();
  await page.reload();
  await expect(showing(page, "Showing 1–100 of 50,000 deals")).toBeVisible();
  console.log(
    "Warm reload + table ready (ms):",
    Math.round(performance.now() - start),
  );
});

test("single rollback, retry, thousand-deal bulk move and partial failure", async ({
  page,
}) => {
  await openFresh(page);
  await searchDeal(page);
  await expect(stage(page, "New Lead")).toBeVisible();
  await reliable(page, undefined, true);
  await changeStage(page, "Contacted");
  await expect(page.getByText("Save failed", { exact: true })).toBeVisible();
  await expect(stage(page, "New Lead")).toBeVisible();
  // Custom issue filter must support a keyboard selection without changing the failed request.
  await page.getByText("Save issues", { exact: true }).click();
  const issueFilter = page.getByRole("combobox", {
    name: /^Filter save issues:/,
  });
  await issueFilter.press("Enter");
  await page
    .getByRole("listbox")
    .getByRole("option", { name: "Conflicts only", exact: true })
    .press("Enter");
  await expect(
    page.getByText("No issues match this filter.", { exact: true }),
  ).toBeVisible();
  await issueFilter.click();
  await page
    .getByRole("listbox")
    .getByRole("option", { name: "Other failed saves", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: `Retry save for ${dealId}`, exact: true }),
  ).toBeVisible();
  await issueFilter.click();
  await page
    .getByRole("listbox")
    .getByRole("option", { name: "All issues", exact: true })
    .click();
  await page.getByText("Save issues", { exact: true }).click();
  await page
    .getByRole("button", { name: "Retry save for Premium Subscription" })
    .click();
  await expect(stage(page, "Contacted")).toBeEnabled();
  await expect(
    page.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear all", exact: true }).click();

  await page.getByRole("button", { name: "My Deals", exact: true }).click();
  await expect(showing(page, "Showing 1–100 of 2,537 deals")).toBeVisible();
  await selectPage(page);
  await page
    .getByRole("button", { name: "Select all 2,537 matching deals" })
    .click();
  const start = performance.now();
  await confirmBulk(page, 2537, "Lost");
  const bulk = page.getByRole("region", { name: "Bulk move status" });
  await expect(bulk.getByText("Move finished", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  console.log(
    "2,537 selection → bulk completion (ms, includes confirmation interaction):",
    Math.round(performance.now() - start),
  );
  await expect(bulk.getByText("2,175 saved", { exact: true })).toBeVisible();
  await expect(bulk.getByText("362 skipped", { exact: true })).toBeVisible();
  await expect(bulk.getByText("0 failed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Lost 5,175/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Dismiss summary" }).click();

  await page.getByRole("button", { name: "All Deals", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Filter by stage: All stages" })
    .click();
  await page.getByRole("option", { name: "New Lead", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("25");
  await reliable(page, undefined, true);
  await selectPage(page);
  await confirmBulk(page, 25, "Lost");
  await expect(
    bulk.getByText("Move finished with save issues", { exact: true }),
  ).toBeVisible();
  await expect(bulk.getByText("24 saved", { exact: true })).toBeVisible();
  await expect(bulk.getByText("1 failed", { exact: true })).toBeVisible();
  await bulk.getByRole("button", { name: "Retry 1 failed saves" }).click();
  await expect(bulk.getByText("Move finished", { exact: true })).toBeVisible();
  await expect(bulk.getByText("1 saved", { exact: true })).toBeVisible();
  await expect(bulk.getByText("0 failed", { exact: true })).toBeVisible();
});

test("same-context live update, version conflict, and explicit resolution", async ({
  page,
  context,
}) => {
  await openFresh(page);
  await searchDeal(page);
  await reliable(page, 3000);
  const other = await context.newPage();
  await other.goto("/");
  await expect(showing(other, "Showing 1–100 of 50,000 deals")).toBeVisible({
    timeout: 60_000,
  });
  await other
    .getByRole("combobox", { name: "Current salesperson: Priya Sharma" })
    .click();
  await other.getByRole("option", { name: "Meera Nair", exact: true }).click();
  await expect(
    other.getByRole("combobox", { name: "Current salesperson: Meera Nair" }),
  ).toBeVisible();
  await searchDeal(other);
  await reliable(other, 3000);

  async function collide(first: string, second: string) {
    await stage(page).click();
    await stage(other).click();
    await Promise.all([
      page.getByRole("option", { name: first, exact: true }).click(),
      other.getByRole("option", { name: second, exact: true }).click(),
    ]);
    const hasConflict = (p: Page) =>
      p.getByText("Save issues", { exact: true }).isVisible();
    await expect
      .poll(
        async () =>
          Number(await hasConflict(page)) + Number(await hasConflict(other)),
      )
      .toBe(1);
    const firstLost = await hasConflict(page);
    const loser = firstLost ? page : other;
    const winner = firstLost ? other : page;
    const requested = firstLost ? first : second;
    const latest = firstLost ? second : first;
    await expect(stage(winner, latest)).toBeEnabled();
    const review = loser.getByRole("button", {
      name: `Review conflict for ${dealId}`,
    });
    if (!(await review.isVisible()))
      await loser.getByText("Save issues", { exact: true }).click();
    await review.click();
    await expect(
      loser.getByRole("dialog", { name: "Resolve save conflict" }),
    ).toBeVisible();
    return { loser, winner, requested, latest };
  }

  const first = await collide("Proposal Sent", "Negotiation");
  await first.loser
    .getByRole("button", { name: "Keep latest", exact: true })
    .press("Enter");
  await expect(stage(first.loser, first.latest)).toBeEnabled();
  await expect(
    first.loser.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();

  const second = await collide("New Lead", "Contacted");
  await second.loser
    .getByRole("button", { name: "Apply my change", exact: true })
    .press("Enter");
  await expect(stage(second.loser, second.requested)).toBeEnabled();
  await expect(
    second.loser.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await expect(stage(second.winner, second.requested)).toBeVisible();

  // Confirm filtered membership is stable until the user requests a refresh.
  await page
    .getByRole("combobox", { name: "Filter by stage: All stages" })
    .click();
  await page
    .getByRole("option", { name: second.requested, exact: true })
    .click();
  await expect(showing(page, "Showing 1–1 of 1 deals")).toBeVisible();
  await changeStage(other, "Demo Done");
  await expect(stage(page, "Demo Done")).toBeVisible();
  await expect(showing(page, "Showing 1–1 of 1 deals")).toBeVisible();
  await page.getByRole("button", { name: "Refresh view", exact: true }).click();
  await expect(showing(page, "Showing 0–0 of 0 deals")).toBeVisible();

  // A draft opened before a teammate's stage edit must not overwrite that stage.
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await searchDeal(page);
  await page
    .getByRole("button", { name: new RegExp(`Edit follow-up for ${dealId}:`) })
    .press("Enter");
  const edit = page.getByRole("dialog", { name: "Edit follow-up date" });
  await edit.getByLabel("Next follow-up date (optional)").fill("2030-01-16");
  await changeStage(other, "Proposal Sent");
  await expect(stage(other, "Proposal Sent")).toBeEnabled();
  await expect(
    page.locator('tbody [aria-label$=": Proposal Sent"]'),
  ).toBeVisible();
  await edit.getByRole("button", { name: "Save follow-up" }).click();
  const reviewDate = page.getByRole("button", {
    name: `Review conflict for ${dealId}`,
  });
  if (!(await reviewDate.isVisible()))
    await page.getByText("Save issues", { exact: true }).click();
  await reviewDate.click();
  await expect(page.getByText("Follow-up only", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Apply my change", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await expect(stage(page, "Proposal Sent")).toBeEnabled();
  await expect(stage(other, "Proposal Sent")).toBeVisible();
  await expect(
    other.getByRole("button", {
      name: new RegExp(`Edit follow-up for ${dealId}: .*2030`),
    }),
  ).toBeVisible();
});

test("owner-specific work queues and keyboard-only filter controls", async ({
  page,
}) => {
  await openFresh(page);
  const user = page.getByRole("combobox", {
    name: "Current salesperson: Priya Sharma",
  });
  await user.press("Enter");
  await page
    .getByRole("option", { name: "Priya Sharma", exact: true })
    .press("ArrowDown");
  await page
    .getByRole("option", { name: "Meera Nair", exact: true })
    .press("ArrowDown");
  await page
    .getByRole("option", { name: "Rohan Das", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Current salesperson: Rohan Das" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "My Deals", exact: true })
    .press("Enter");
  const owner = () =>
    page.getByRole("combobox", { name: "Filter by owner: Rohan Das" });
  await expect(owner()).toBeDisabled();
  await expect(
    page.getByRole("cell", { name: "Rohan Das", exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Due Today", exact: true })
    .press("Enter");
  await expect(owner()).toBeEnabled();
  await expect(
    page.getByRole("cell", { name: "Rohan Das", exact: true }).first(),
  ).toBeVisible();
  await owner().press("Enter");
  await page
    .getByRole("option", { name: "Rohan Das", exact: true })
    .press("Home");
  await page
    .getByRole("option", { name: "All owners", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Filter by owner: All owners" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Overdue", exact: true })
    .press("Enter");
  await expect(owner()).toBeEnabled();
  await expect(
    page.getByRole("cell", { name: "Rohan Das", exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Current salesperson: Rohan Das" })
    .press("Enter");
  await page
    .getByRole("option", { name: "Rohan Das", exact: true })
    .press("Home");
  await page
    .getByRole("option", { name: "Priya Sharma", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Filter by owner: Priya Sharma" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "All Deals", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("combobox", { name: "Filter by owner: All owners" }),
  ).toBeEnabled();
  await expect(showing(page, "Showing 1–100 of 50,000 deals")).toBeVisible();

  // Tab order through search and dropdown, Escape returns to trigger.
  const search = page.getByRole("textbox", { name: "Search deals" });
  await search.focus();
  await page.keyboard.press("Tab");
  const allOwners = page.getByRole("combobox", {
    name: "Filter by owner: All owners",
  });
  await expect(allOwners).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(allOwners).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(search).toBeFocused();
  const selectAll = page.getByRole("checkbox", {
    name: "Select all deals on this page",
  });
  await selectAll.press("Space");
  await expect(selectAll).toBeChecked();
  await chooseBulkStage(page, "Lost", true);
  await page
    .getByRole("button", { name: "Move to stage", exact: true })
    .press("Enter");
  const dialog = page.getByRole("dialog", { name: "Move 100 deals?" });
  await expect(
    dialog.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    dialog.getByRole("button", { name: "Confirm move", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Move to stage", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Clear", exact: true }).press("Enter");
  await page.getByRole("link", { name: "Skip to pagination" }).press("Enter");
  await expect(page.locator("#pipeline-pagination")).toBeFocused();
  await page
    .getByRole("button", { name: "Next page", exact: true })
    .press("Enter");
  await expect(showing(page, "Showing 101–200 of 50,000 deals")).toBeVisible();
  const settings = page.getByRole("button", {
    name: "Open simulation settings",
  });
  await settings.press("Enter");
  const settingsDialog = page.getByRole("dialog", {
    name: "Simulation settings",
  });
  await expect(
    settingsDialog.getByRole("button", { name: "Close simulation settings" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    settingsDialog.getByRole("button", { name: "Done", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settingsDialog).toBeHidden();
  await expect(settings).toBeFocused();
});

test("follow-up editing, failed save, closed stage protection, explicit reopen and persistence", async ({
  page,
}) => {
  await openFresh(page);
  await searchDeal(page);
  await reliable(page);
  const editButton = () =>
    page.getByRole("button", {
      name: new RegExp(`Edit follow-up for ${dealId}:`),
    });
  const editDialog = () =>
    page.getByRole("dialog", { name: "Edit follow-up date" });
  const oldLabel = await editButton().getAttribute("aria-label");
  const oldUpdatedAt = await page
    .locator("tbody time")
    .getAttribute("datetime");
  await expect(
    page.getByRole("columnheader", { name: "Licences" }),
  ).toBeVisible();
  await expect(page.locator("tbody .licences")).toHaveText(/^\d+$/);
  await expect(page.locator("tbody .money")).toHaveText(/₹/);

  await editButton().press("Enter");
  await expect(
    editDialog().getByLabel("Next follow-up date (optional)"),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(editDialog()).toBeHidden();
  await expect(editButton()).toBeFocused();

  await reliable(page, undefined, true);
  await editButton().press("Enter");
  await editDialog()
    .getByLabel("Next follow-up date (optional)")
    .fill("2030-01-15");
  await editDialog()
    .getByRole("button", { name: "Save follow-up" })
    .press("Enter");
  await expect(page.getByText("Save failed", { exact: true })).toBeVisible();
  await expect(editButton()).toHaveAttribute("aria-label", oldLabel!);
  await expect(page.locator("tbody time")).toHaveAttribute(
    "datetime",
    oldUpdatedAt!,
  );
  await page
    .getByRole("button", { name: "Retry save for Premium Subscription" })
    .press("Enter");
  await expect(
    page.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await expect(editButton()).toHaveAttribute("aria-label", /2030/);
  await expect(page.locator("tbody time")).not.toHaveAttribute(
    "datetime",
    oldUpdatedAt!,
  );
  await expect(stage(page, "New Lead")).toBeEnabled();

  // Closing automatically clears the date and makes the ordinary stage control read-only.
  await changeStage(page, "Won");
  await expect(
    page.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await expect(stage(page, "Won")).toBeDisabled();
  await expect(editButton()).toHaveCount(0);
  await selectPage(page);
  await confirmBulk(page, 1, "New Lead");
  const bulk = page.getByRole("region", { name: "Bulk move status" });
  await expect(bulk.getByText("0 saved", { exact: true })).toBeVisible();
  await expect(bulk.getByText("1 skipped", { exact: true })).toBeVisible();
  await expect(stage(page, "Won")).toBeDisabled();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Dismiss summary" }).click();

  const reopen = page.getByRole("button", { name: `Reopen deal ${dealId}` });
  await reopen.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Reopen deal?" });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", { name: "Cancel", exact: true })
    .press("Enter");
  await expect(stage(page, "Won")).toBeDisabled();
  await reopen.press("Enter");
  await dialog.getByLabel("Next follow-up date (optional)").fill("2030-01-15");
  await dialog.getByRole("button", { name: "Confirm reopen" }).press("Enter");
  await expect(stage(page, "Negotiation")).toBeEnabled();
  await expect(
    page.getByRole("cell", { name: "✓ Saved", exact: true }),
  ).toBeVisible();
  await expect(editButton()).toHaveAttribute("aria-label", /2030/);
  await page.reload();
  await expect(showing(page, "Showing 1–100 of 50,000 deals")).toBeVisible({
    timeout: 60_000,
  });
  await searchDeal(page);
  await expect(stage(page, "Negotiation")).toBeEnabled();
  await expect(editButton()).toHaveAttribute("aria-label", /2030/);
});
