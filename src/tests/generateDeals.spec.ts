import { describe, it, expect, beforeAll } from "vitest";
import { generateUsers } from "../utils/generateUsers";
import { generateDeals } from "../utils/generateDeals";
import {
  TOTAL_DEALS,
  TOTAL_USERS,
  STAGE_DISTRIBUTION,
} from "../constants/pipeline";
import type { Deal } from "../types/deal";

describe("Sales Pipeline dataset", () => {
  const users = generateUsers();
  const now = new Date("2026-12-21T10:00:00Z");

  let deals: Deal[];

  beforeAll(() => {
    deals = generateDeals(users, 42, now);
  });

  it("generates exactly 20 salespeople", () => {
    expect(users).toHaveLength(TOTAL_USERS);
  });

  it("generates exactly 50,000 deals", () => {
    expect(deals).toHaveLength(TOTAL_DEALS);
  });

  it("generates unique deal IDs", () => {
    const ids = new Set(deals.map((deal) => deal.id));

    expect(ids.size).toBe(TOTAL_DEALS);
  });

  it("matches the expected stage distribution", () => {
    const counts = deals.reduce<Record<string, number>>((result, deal) => {
      result[deal.stage] = (result[deal.stage] ?? 0) + 1;
      return result;
    }, {});

    expect(counts).toEqual(STAGE_DISTRIBUTION);
  });

  it("assigns every deal to a valid salesperson", () => {
    const userIds = new Set(users.map((user) => user.id));

    expect(deals.every((deal) => userIds.has(deal.ownerId))).toBe(true);
  });

  it("preserves the seed's owner/stage distribution for large bulk regression", () => {
    const priya = deals.filter((deal) => deal.ownerId === "user-1");
    expect(priya).toHaveLength(2537);
    expect(
      priya.filter((deal) => deal.stage === "Won" || deal.stage === "Lost"),
    ).toHaveLength(362);
    expect(
      priya.filter((deal) => deal.stage !== "Won" && deal.stage !== "Lost"),
    ).toHaveLength(2175);
  });

  it("generates a positive whole licence count for every deal", () => {
    expect(
      deals.every(
        (deal) => Number.isSafeInteger(deal.licences) && deal.licences > 0,
      ),
    ).toBe(true);
  });

  it("initializes every deal with version 1", () => {
    expect(deals.every((deal) => deal.version === 1)).toBe(true);
  });

  it("does not schedule follow-ups for closed deals", () => {
    const closedDeals = deals.filter(
      (deal) => deal.stage === "Won" || deal.stage === "Lost",
    );

    expect(closedDeals.every((deal) => deal.nextFollowUpAt === null)).toBe(
      true,
    );
  });

  it("maintains valid creation and update dates", () => {
    expect(
      deals.every(
        (deal) =>
          Date.parse(deal.createdAt) <= Date.parse(deal.updatedAt) &&
          Date.parse(deal.updatedAt) <= now.getTime(),
      ),
    ).toBe(true);
  });

  it("generates reproducible data using the same seed", () => {
    const secondDataset = generateDeals(users, 42, now);

    expect(secondDataset).toEqual(deals);
  });

  it("rejects an empty salesperson list", () => {
    expect(() => generateDeals([])).toThrow();
  });
});
