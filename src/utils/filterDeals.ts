import type { Deal } from "../types/deal";
import type { DateRange, DealFilters, DealSort } from "../types/filters";

import { PIPELINE_STAGES } from "../constants/pipeline";

function getDayStart(date: Date): number {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);

  return result.getTime();
}

function getNextDayStart(date: Date): number {
  const result = new Date(date);
  result.setDate(result.getDate() + 1);
  result.setHours(0, 0, 0, 0);

  return result.getTime();
}

function getDateBounds(range: DateRange) {
  return {
    from: range.from
      ? getDayStart(new Date(`${range.from}T00:00:00`))
      : -Infinity,

    to: range.to ? getNextDayStart(new Date(`${range.to}T00:00:00`)) : Infinity,
  };
}

function matchesDateRange(
  date: string | null,
  bounds: { from: number; to: number },
): boolean {
  if (bounds.from === -Infinity && bounds.to === Infinity) {
    return true;
  }

  if (!date) return false;

  const timestamp = new Date(date).getTime();

  return timestamp >= bounds.from && timestamp < bounds.to;
}

export function filterDeals(
  deals: Iterable<Deal>,
  filters: DealFilters,
  currentUserId: string,
  now = new Date(),
): Deal[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const selectedStages = new Set(filters.stages);
  const selectedOwners = new Set(filters.ownerIds);

  const todayStart = getDayStart(now);
  const tomorrowStart = getNextDayStart(now);

  const followUpBounds = getDateBounds(filters.followUpDate);
  const updatedBounds = getDateBounds(filters.updatedDate);

  const result: Deal[] = [];

  for (const deal of deals) {
    const isClosed = deal.stage === "Won" || deal.stage === "Lost";

    switch (filters.quickFilter) {
      case "my-deals":
        if (deal.ownerId !== currentUserId) continue;
        break;

      case "due-today": {
        if (isClosed || !deal.nextFollowUpAt) continue;

        const followUp = new Date(deal.nextFollowUpAt).getTime();

        if (followUp < todayStart || followUp >= tomorrowStart) {
          continue;
        }

        break;
      }

      case "overdue": {
        if (isClosed || !deal.nextFollowUpAt) continue;

        const followUp = new Date(deal.nextFollowUpAt).getTime();

        if (followUp >= todayStart) continue;

        break;
      }
    }

    if (selectedStages.size > 0 && !selectedStages.has(deal.stage)) {
      continue;
    }

    if (
      filters.quickFilter !== "my-deals" &&
      selectedOwners.size > 0 &&
      !selectedOwners.has(deal.ownerId)
    ) {
      continue;
    }

    if (
      query &&
      !deal.name.toLowerCase().includes(query) &&
      !deal.company.toLowerCase().includes(query) &&
      !deal.id.toLowerCase().includes(query)
    ) {
      continue;
    }

    if (!matchesDateRange(deal.nextFollowUpAt, followUpBounds)) {
      continue;
    }

    if (!matchesDateRange(deal.updatedAt, updatedBounds)) {
      continue;
    }

    result.push(deal);
  }

  return result;
}

const collator = new Intl.Collator(undefined, {
  sensitivity: "base",
  numeric: true,
});

export function sortDeals(deals: Deal[], sort: DealSort): Deal[] {
  const direction = sort.direction === "asc" ? 1 : -1;

  return [...deals].sort((a, b) => {
    const first = a[sort.field];
    const second = b[sort.field];

    // Missing values always appear last.
    if (first === null && second === null) {
      return collator.compare(a.id, b.id);
    }

    if (first === null) return 1;
    if (second === null) return -1;

    let comparison = 0;

    if (sort.field === "stage") {
      comparison =
        PIPELINE_STAGES.indexOf(a.stage) - PIPELINE_STAGES.indexOf(b.stage);
    } else if (typeof first === "number" && typeof second === "number") {
      comparison = first - second;
    } else if (sort.field === "nextFollowUpAt" || sort.field === "updatedAt") {
      comparison = new Date(first).getTime() - new Date(second).getTime();
    } else {
      comparison = collator.compare(String(first), String(second));
    }

    return comparison * direction || collator.compare(a.id, b.id);
  });
}
