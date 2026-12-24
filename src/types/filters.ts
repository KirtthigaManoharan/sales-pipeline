import type { DealStage } from "./deal";

export type QuickFilter = "all" | "my-deals" | "due-today" | "overdue";

export type SortField =
  | "name"
  | "company"
  | "value"
  | "licences"
  | "stage"
  | "nextFollowUpAt"
  | "updatedAt";

export type SortDirection = "asc" | "desc";

export interface DateRange {
  from: string | null;
  to: string | null;
}

export interface DealFilters {
  quickFilter: QuickFilter;
  searchQuery: string;
  stages: DealStage[];
  ownerIds: string[];
  followUpDate: DateRange;
  updatedDate: DateRange;
}

export interface DealSort {
  field: SortField;
  direction: SortDirection;
}
