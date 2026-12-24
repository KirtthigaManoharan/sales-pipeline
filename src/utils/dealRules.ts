import type { Deal, DealStage } from "../types/deal";

export const REOPEN_STAGE: DealStage = "Negotiation";

export function isClosedStage(stage: DealStage): boolean {
  return stage === "Won" || stage === "Lost";
}

// Keep the existing seed's random sequence unchanged, including owners and stages.
export function licencesForDealId(id: string): number {
  let hash = 0;
  for (const character of id)
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  return 1 + (hash % 250);
}

// Also supports records loaded from the original browser database.
export function normalizeDeal(deal: Deal): Deal {
  const licences =
    Number.isSafeInteger(deal.licences) && deal.licences > 0
      ? deal.licences
      : licencesForDealId(deal.id);
  const nextFollowUpAt = isClosedStage(deal.stage) ? null : deal.nextFollowUpAt;
  return licences === deal.licences && nextFollowUpAt === deal.nextFollowUpAt
    ? deal
    : { ...deal, licences, nextFollowUpAt };
}

export interface DealChange {
  stage?: DealStage;
  nextFollowUpAt?: string | null;
  reopen?: boolean;
}

export function isValidFollowUp(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export function validateDealChange(
  deal: Deal,
  change: DealChange,
): string | null {
  const target = change.stage ?? deal.stage;
  if (change.stage === undefined && change.nextFollowUpAt === undefined) {
    return "No changes were requested.";
  }
  if (
    change.nextFollowUpAt !== undefined &&
    !isValidFollowUp(change.nextFollowUpAt)
  ) {
    return "Invalid follow-up date.";
  }
  if (
    change.reopen &&
    (!isClosedStage(deal.stage) || target !== REOPEN_STAGE)
  ) {
    return "Only a closed deal can be explicitly reopened to Negotiation.";
  }
  if (isClosedStage(deal.stage) && target !== deal.stage && !change.reopen) {
    return "Closed deals must be reopened individually before changing stage.";
  }
  if (
    isClosedStage(target) &&
    change.nextFollowUpAt !== undefined &&
    change.nextFollowUpAt !== null
  ) {
    return "Closed deals cannot have a follow-up date.";
  }
  return null;
}

export function projectDealChange(deal: Deal, change: DealChange): Deal {
  const stage = change.stage ?? deal.stage;
  return {
    ...deal,
    stage,
    nextFollowUpAt: isClosedStage(stage)
      ? null
      : change.nextFollowUpAt === undefined
        ? deal.nextFollowUpAt
        : change.nextFollowUpAt,
  };
}

export function isChangeSatisfied(deal: Deal, change: DealChange): boolean {
  if (
    change.nextFollowUpAt !== undefined &&
    change.nextFollowUpAt !== deal.nextFollowUpAt
  )
    return false;
  const projected = projectDealChange(deal, change);
  return (
    projected.stage === deal.stage &&
    projected.nextFollowUpAt === deal.nextFollowUpAt
  );
}

export function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function fromDateInput(value: string): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Enter a valid date.");
  const date = new Date(`${value}T09:00:00`);
  if (toDateInput(date.toISOString()) !== value)
    throw new Error("Enter a valid date.");
  return date.toISOString();
}
