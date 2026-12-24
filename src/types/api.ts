import type { Deal, DealStage } from "./deal";

// API error types
export type ApiErrorCode =
  | "NETWORK_FAILURE"
  | "CONFLICT"
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "STORAGE_ERROR"
  | "RESET_REQUIRED";

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  currentDeal?: Deal;
}

// Generic API response
export type ApiResponse<T> =
  | {
      success: true;
      data: T;
    }
  | {
      success: false;
      error: ApiError;
    };

// Individual stage update
export interface UpdateStageRequest {
  dealId: string;
  stage?: DealStage;
  nextFollowUpAt?: string | null;
  reopen?: boolean;
  expectedVersion: number;
  updatedBy: string;
}

// Bulk stage update
export interface BulkUpdateStageRequest {
  deals: {
    dealId: string;
    expectedVersion: number;
  }[];
  stage: DealStage;
  updatedBy: string;
}

// Individual result within a bulk operation
export type BulkUpdateStageItemResult =
  | {
      dealId: string;
      success: true;
      data: Deal;
    }
  | {
      dealId: string;
      success: false;
      error: ApiError;
    };

// Overall bulk operation result
export interface BulkUpdateStageResult {
  results: BulkUpdateStageItemResult[];
  totalCount: number;
  successCount: number;
  failureCount: number;
}
