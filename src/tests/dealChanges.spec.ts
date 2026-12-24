import "fake-indexeddb/auto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import {
  getDatabase,
  initializeDatabase,
  getDealById,
} from "../services/database";
import { updateStage, bulkUpdateStage } from "../services/mockApi";
import {
  setNetworkConfig,
  setFailNextSave,
  resetNetworkConfig,
} from "../services/networkSimulator";
import { closeLiveSync } from "../services/liveSync";
import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import { generateUsers } from "../utils/generateUsers";
import {
  licencesForDealId,
  normalizeDeal,
  fromDateInput,
  toDateInput,
} from "../utils/dealRules";
import type { Deal } from "../types/deal";

function fixture(
  id = "deal-00001",
  stage: Deal["stage"] = "New Lead",
  ownerId = "user-1",
): Deal {
  return {
    id,
    name: "Software subscription",
    company: "Acme",
    ownerId,
    stage,
    licences: 50,
    value: 500000,
    nextFollowUpAt:
      stage === "Won" || stage === "Lost" ? null : new Date().toISOString(),
    createdAt: "2020-01-01T00:00:00.000Z",
    updatedAt: "2020-01-01T00:00:00.000Z",
    updatedBy: ownerId,
    version: 1,
  };
}

describe("Versioned deal changes and work queues", () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    setNetworkConfig({ minDelay: 0, maxDelay: 0, failureRate: 0 });
    setFailNextSave(false);
    const db = await getDatabase();
    await db.clear("deals");
    await db.clear("metadata");
  });
  afterAll(async () => {
    resetNetworkConfig();
    closeLiveSync();
    const db = await getDatabase();
    db.close();
  });

  it("migrates existing records without replacing IDs, owner, stage or version", async () => {
    const db = await getDatabase();
    const old = {
      ...fixture("deal-00002", "Won"),
      licences: undefined,
      nextFollowUpAt: new Date().toISOString(),
      version: 8,
    };
    await db.put("deals", old as unknown as Deal);
    await db.put("metadata", { key: "initialized", value: true });
    await initializeDatabase();
    const saved = await db.get("deals", old.id);
    expect(saved).toEqual({
      ...old,
      licences: licencesForDealId(old.id),
      nextFollowUpAt: null,
    });
    expect(await db.count("deals")).toBe(1);
    await initializeDatabase();
    expect(await db.get("deals", old.id)).toEqual(saved);
  });

  it("preserves the version on rejected closed-stage changes and explicitly reopens", async () => {
    const db = await getDatabase();
    const deal = fixture("deal-00002", "Won");
    await db.put("deals", deal);
    const base = { dealId: deal.id, expectedVersion: 1, updatedBy: "user-2" };
    expect(await updateStage({ ...base, stage: "New Lead" })).toMatchObject({
      success: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(await updateStage({ ...base, stage: "Lost" })).toMatchObject({
      success: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(
      await updateStage({
        ...base,
        nextFollowUpAt: "2027-01-01T09:00:00.000Z",
      }),
    ).toMatchObject({ success: false, error: { code: "INVALID_INPUT" } });
    expect(await getDealById(deal.id)).toEqual(deal);
    const result = await updateStage({
      ...base,
      stage: "Negotiation",
      reopen: true,
      nextFollowUpAt: "2027-01-01T09:00:00.000Z",
    });
    expect(result).toMatchObject({
      success: true,
      data: {
        stage: "Negotiation",
        version: 2,
        updatedBy: "user-2",
        nextFollowUpAt: "2027-01-01T09:00:00.000Z",
      },
    });
  });

  it("clears follow-ups on closing, keeps date on normal movements, and supports date-only saves", async () => {
    const db = await getDatabase();
    const deal = fixture();
    await db.put("deals", deal);
    const date = "2027-01-15T09:00:00.000Z";
    expect(
      await updateStage({
        dealId: deal.id,
        nextFollowUpAt: date,
        expectedVersion: 1,
        updatedBy: "user-2",
      }),
    ).toMatchObject({
      success: true,
      data: {
        stage: "New Lead",
        nextFollowUpAt: date,
        version: 2,
        updatedBy: "user-2",
      },
    });
    expect(Date.parse((await getDealById(deal.id))!.updatedAt)).toBeGreaterThan(
      Date.parse(deal.updatedAt),
    );
    expect(
      await updateStage({
        dealId: deal.id,
        stage: "Contacted",
        expectedVersion: 2,
        updatedBy: "user-2",
      }),
    ).toMatchObject({
      success: true,
      data: { nextFollowUpAt: date, version: 3 },
    });
    expect(
      await updateStage({
        dealId: deal.id,
        stage: "Lost",
        expectedVersion: 3,
        updatedBy: "user-2",
      }),
    ).toMatchObject({
      success: true,
      data: { nextFollowUpAt: null, version: 4 },
    });
  });

  it("rejects invalid dates and does not commit a forced failure", async () => {
    const db = await getDatabase();
    const deal = fixture();
    await db.put("deals", deal);
    const base = { dealId: deal.id, expectedVersion: 1, updatedBy: "user-1" };
    expect(
      await updateStage({
        ...base,
        nextFollowUpAt: "2027-02-30T09:00:00.000Z",
      }),
    ).toMatchObject({ success: false, error: { code: "INVALID_INPUT" } });
    setFailNextSave(true);
    expect(await updateStage({ ...base, nextFollowUpAt: null })).toMatchObject({
      success: false,
      error: { code: "NETWORK_FAILURE" },
    });
    expect(await getDealById(deal.id)).toEqual(deal);
    expect(await updateStage({ ...base, nextFollowUpAt: null })).toMatchObject({
      success: true,
      data: { nextFollowUpAt: null, version: 2 },
    });
  });

  it("rejects stale competing date and stage writes atomically", async () => {
    const db = await getDatabase();
    await db.put("deals", fixture());
    const base = {
      dealId: "deal-00001",
      expectedVersion: 1,
      updatedBy: "user-1",
    };
    const responses = await Promise.all([
      updateStage({ ...base, stage: "Contacted" }),
      updateStage({ ...base, updatedBy: "user-2", nextFollowUpAt: null }),
    ]);
    expect(responses.filter((r) => r.success)).toHaveLength(1);
    expect(responses.filter((r) => !r.success)).toMatchObject([
      { success: false, error: { code: "CONFLICT" } },
    ]);
    expect((await getDealById(base.dealId))!.version).toBe(2);
  });

  it("bulk API protects closed deals even when called outside the UI", async () => {
    const db = await getDatabase();
    await db.put("deals", fixture("deal-00001"));
    await db.put("deals", fixture("deal-00002", "Won"));
    const result = await bulkUpdateStage({
      stage: "Lost",
      updatedBy: "user-1",
      deals: [
        { dealId: "deal-00001", expectedVersion: 1 },
        { dealId: "deal-00002", expectedVersion: 1 },
      ],
    });
    expect(result).toMatchObject({
      success: true,
      data: { successCount: 1, failureCount: 1 },
    });
    expect(await getDealById("deal-00002")).toMatchObject({
      stage: "Won",
      version: 1,
    });
  });

  it("defaults owner for personal queues, permits due/overdue override, and resets all deals", () => {
    const users = useUserStore();
    users.users = generateUsers();
    users.switchUser("user-3");
    const store = usePipelineStore();
    store.dealsById.set(
      "deal-00001",
      fixture("deal-00001", "New Lead", "user-3"),
    );
    store.dealsById.set(
      "deal-00002",
      fixture("deal-00002", "New Lead", "user-1"),
    );
    store.setFilters({ quickFilter: "my-deals" });
    expect(store.filters.ownerIds).toEqual(["user-3"]);
    expect(store.viewDealIds).toEqual(["deal-00001"]);
    store.setFilters({ ownerIds: ["user-1"] });
    expect(store.filters.ownerIds).toEqual(["user-3"]);
    store.setFilters({ quickFilter: "due-today" });
    expect(store.filters.ownerIds).toEqual(["user-3"]);
    store.setFilters({ ownerIds: [] });
    expect(store.filteredCount).toBe(2);
    store.setFilters({ quickFilter: "overdue" });
    expect(store.filters.ownerIds).toEqual(["user-3"]);
    users.switchUser("user-2");
    store.updateViewForCurrentUser();
    expect(store.filters.ownerIds).toEqual(["user-2"]);
    store.setFilters({ quickFilter: "all" });
    expect(store.filters.ownerIds).toEqual([]);
    expect(store.filteredCount).toBe(2);
  });

  it("date-only conflict resolution preserves the newer stage", async () => {
    const db = await getDatabase();
    const before = fixture();
    const latest = { ...before, stage: "Contacted" as const, version: 2 };
    await db.put("deals", latest);
    const store = usePipelineStore();
    store.dealsById.set(latest.id, latest);
    const date = "2027-01-15T09:00:00.000Z";
    expect(await store.updateDealFollowUp(latest.id, date, 1)).toBe(false);
    expect(store.getDealConflict(latest.id)).toMatchObject({
      attemptedFollowUp: date,
      currentDeal: { stage: "Contacted" },
    });
    expect(
      await store.resolveDealConflict(latest.id, "APPLY_MY_CHANGE", 2),
    ).toBe(true);
    expect(await getDealById(latest.id)).toMatchObject({
      stage: "Contacted",
      nextFollowUpAt: date,
      version: 3,
    });
  });

  it("optimistically changes a follow-up, rolls back on failure, and retries the original date", async () => {
    const db = await getDatabase();
    const deal = fixture();
    await db.put("deals", deal);
    const store = usePipelineStore();
    store.dealsById.set(deal.id, deal);
    setNetworkConfig({ minDelay: 5, maxDelay: 5, failureRate: 0 });
    setFailNextSave(true);
    const date = "2027-01-15T09:00:00.000Z";
    const pending = store.updateDealFollowUp(deal.id, date, 1);
    expect(store.getDisplayedDeal(deal.id)?.nextFollowUpAt).toBe(date);
    expect(store.getDeal(deal.id)?.nextFollowUpAt).toBe(deal.nextFollowUpAt);
    expect(await pending).toBe(false);
    expect(store.getDisplayedDeal(deal.id)?.nextFollowUpAt).toBe(
      deal.nextFollowUpAt,
    );
    expect(store.getFailedUpdate(deal.id)?.nextFollowUpAt).toBe(date);
    expect(await store.retryDealUpdate(deal.id)).toBe(true);
    expect(await getDealById(deal.id)).toMatchObject({
      nextFollowUpAt: date,
      stage: "New Lead",
      version: 2,
    });
  });

  it("counts closed deals as skipped in the bulk store and prevents implicit reopening", async () => {
    const db = await getDatabase();
    const active = fixture();
    const closed = fixture("deal-00002", "Won");
    await db.put("deals", active);
    await db.put("deals", closed);
    const store = usePipelineStore();
    store.dealsById.set(active.id, active);
    store.dealsById.set(closed.id, closed);
    store.rebuildView();
    store.selectAllMatchingDeals();
    expect(await store.bulkMoveDeals("Lost")).toMatchObject({
      totalCount: 2,
      processedCount: 2,
      successCount: 1,
      failureCount: 0,
      skippedCount: 1,
    });
    expect(await getDealById(closed.id)).toEqual(closed);
    expect(
      await store.saveDealChange(closed.id, { stage: "New Lead" }, 0),
    ).toBe(false);
    expect(
      await store.resolveDealConflict(closed.id, "APPLY_MY_CHANGE", 1),
    ).toBe(false);
    expect(await store.resolveDealConflict(closed.id, "KEEP_LATEST", 1)).toBe(
      true,
    );
  });

  it("normalizes legacy rows and converts dates without UTC day shifts", () => {
    const old = { ...fixture(), licences: undefined };
    expect(normalizeDeal(old as unknown as Deal).licences).toBe(
      licencesForDealId(old.id),
    );
    expect(toDateInput(fromDateInput("2027-01-15"))).toBe("2027-01-15");
    expect(() => fromDateInput("2027-02-30")).toThrow();
  });
});
