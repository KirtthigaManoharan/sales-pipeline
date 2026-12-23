import type { Deal, DealStage } from './deal'
import type { ApiError } from "./api";

export interface PendingStageUpdate {
  dealId: string;
  targetStage: DealStage;
  expectedVersion: number;
  updatedBy: string;
}

export interface FailedStageUpdate {
  dealId: string;
  targetStage: DealStage;
  expectedVersion: number;
  updatedBy: string;
  error: ApiError;
}

export interface BulkOperationProgress {
  totalCount: number;
  processedCount: number;
  successCount: number;
  failureCount: number;
  skippedCount: number;
}

export interface BulkOperationSummary extends BulkOperationProgress {
  targetStage: DealStage;
  failedDealIds: string[];
}

export type ConflictResolution =
  | 'KEEP_LATEST'
  | 'APPLY_MY_CHANGE'

export interface DealConflict {
  dealId: string
  attemptedStage: DealStage
  expectedVersion: number
  attemptedBy: string
  currentDeal: Deal
}