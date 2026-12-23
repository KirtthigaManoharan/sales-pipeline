export const PIPELINE_STAGES = [
  "New Lead",
  "Contacted",
  "Demo Done",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
] as const;

export const TOTAL_DEALS = 50_000;

export const TOTAL_USERS = 20;

export const DEFAULT_PAGE_SIZE = 100;

export const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

export const SEARCH_DEBOUNCE_MS = 300;

export const BULK_BATCH_SIZE = 500;

export const BULK_CONCURRENCY_LIMIT = 3;

export const DEFAULT_NETWORK_CONFIG = {
  minDelay: 300,
  maxDelay: 1500,
  failureRate: 10,
} as const;

export const STAGE_DISTRIBUTION = {
  "New Lead": 12_000,
  Contacted: 10_000,
  "Demo Done": 8_000,
  "Proposal Sent": 7_000,
  Negotiation: 6_000,
  Won: 4_000,
  Lost: 3_000,
} as const;
