import type { Deal, DealStage } from "../types/deal";
import type { User } from "../types/user";
import { licencesForDealId } from "./dealRules";
import { STAGE_DISTRIBUTION } from "../constants/pipeline";

const COMPANY_PREFIXES = [
  "Acme",
  "Vertex",
  "BluePeak",
  "Nova",
  "Bright",
  "Summit",
  "Cloud",
  "Prime",
  "Global",
  "NextGen",
];

const COMPANY_SUFFIXES = [
  "Technologies",
  "Solutions",
  "Systems",
  "Enterprises",
  "Consulting",
  "Digital",
  "Industries",
  "Services",
];

const DEAL_NAMES = [
  "Enterprise Subscription",
  "Annual Renewal",
  "Product Upgrade",
  "Business Expansion",
  "Premium Subscription",
  "Software Implementation",
  "Platform Migration",
  "New Partnership",
];

const DAY_MS = 24 * 60 * 60 * 1000;

function createRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function generateDeals(
  users: User[],
  seed = 42,
  now = new Date(),
): Deal[] {
  if (users.length === 0) {
    throw new Error("At least one salesperson is required");
  }

  const random = createRandom(seed);

  const randomInt = (min: number, max: number) =>
    Math.floor(random() * (max - min + 1)) + min;

  function pick<T>(items: readonly T[]): T {
    return items[randomInt(0, items.length - 1)]!;
  }

  const deals: Deal[] = [];
  const nowMs = now.getTime();

  let dealId = 1;

  for (const [stage, count] of Object.entries(STAGE_DISTRIBUTION)) {
    for (let index = 0; index < count; index++) {
      const owner = pick(users);

      const company = `${pick(COMPANY_PREFIXES)} ${pick(COMPANY_SUFFIXES)}`;

      const createdAt = nowMs - randomInt(1, 365) * DAY_MS;

      const updatedAt = randomInt(createdAt, nowMs);

      const isClosed = stage === "Won" || stage === "Lost";

      const followUpDate = new Date(now);

      followUpDate.setDate(followUpDate.getDate() + randomInt(-30, 30));

      followUpDate.setHours(9, 0, 0, 0);

      deals.push({
        id: `deal-${String(dealId).padStart(5, "0")}`,
        name: pick(DEAL_NAMES),
        company,
        value: randomInt(1000, 100000),
        licences: licencesForDealId(`deal-${String(dealId).padStart(5, "0")}`),
        ownerId: owner.id,
        stage: stage as DealStage,
        nextFollowUpAt:
          isClosed || random() < 0.1 ? null : followUpDate.toISOString(),
        createdAt: new Date(createdAt).toISOString(),
        updatedAt: new Date(updatedAt).toISOString(),
        updatedBy: owner.id,
        version: 1,
      });

      dealId++;
    }
  }

  // Shuffle records so the dataset is not grouped by stage.
  // Fisher-Yates shuffle: O(n) time complexity.
  for (let index = deals.length - 1; index > 0; index--) {
    const randomIndex = randomInt(0, index);

    const current = deals[index]!;
    deals[index] = deals[randomIndex]!;
    deals[randomIndex] = current;
  }

  return deals;
}
