import { publishDealUpdates } from "./liveSync";
import { getAllDeals, getAllUsers, updateDealStage } from "./database";

import type {
  ApiError,
  ApiResponse,
  UpdateStageRequest,
  BulkUpdateStageRequest,
  BulkUpdateStageResult,
  BulkUpdateStageItemResult,
} from "../types/api";

import {
  simulateNetwork,
  simulateLatency,
  shouldSaveFail,
  NetworkError,
} from "./networkSimulator";

import { isValidFollowUp } from "../utils/dealRules";
import { PIPELINE_STAGES } from "../constants/pipeline";
import type { Deal } from "../types/deal";
import type { User } from "../types/user";

function handleApiError(error: unknown): ApiError {
  if (error instanceof NetworkError) {
    return {
      code: "NETWORK_FAILURE",
      message: error.message,
    };
  }

  return {
    code: "STORAGE_ERROR",
    message:
      error instanceof Error ? error.message : "An unexpected error occurred",
  };
}

function validateUpdateRequest(request: UpdateStageRequest): ApiError | null {
  if (!request.dealId?.trim()) {
    return {
      code: "INVALID_INPUT",
      message: "Deal ID is required",
    };
  }

  if (request.stage !== undefined && !PIPELINE_STAGES.includes(request.stage)) {
    return {
      code: "INVALID_INPUT",
      message: "Invalid pipeline stage",
    };
  }

  if (
    (request.stage === undefined && request.nextFollowUpAt === undefined) ||
    (request.nextFollowUpAt !== undefined &&
      !isValidFollowUp(request.nextFollowUpAt))
  ) {
    return { code: "INVALID_INPUT", message: "Invalid deal change" };
  }
  if (
    !Number.isSafeInteger(request.expectedVersion) ||
    request.expectedVersion < 0
  ) {
    return {
      code: "INVALID_INPUT",
      message: "Invalid deal version",
    };
  }

  if (!request.updatedBy?.trim()) {
    return {
      code: "INVALID_INPUT",
      message: "Updated by is required",
    };
  }

  return null;
}

export async function getDeals(): Promise<ApiResponse<Deal[]>> {
  try {
    await simulateNetwork();

    const deals = await getAllDeals();

    return {
      success: true,
      data: deals,
    };
  } catch (error) {
    return {
      success: false,
      error: handleApiError(error),
    };
  }
}

export async function getUsers(): Promise<ApiResponse<User[]>> {
  try {
    await simulateNetwork();

    const users = await getAllUsers();

    return {
      success: true,
      data: users,
    };
  } catch (error) {
    return {
      success: false,
      error: handleApiError(error),
    };
  }
}

async function persistStageUpdate(
  request: UpdateStageRequest,
): Promise<ApiResponse<Deal>> {
  const result = await updateDealStage(request);

  switch (result.status) {
    case "SUCCESS":
      return {
        success: true,
        data: result.deal,
      };

    case "NOT_FOUND":
      return {
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Deal not found",
        },
      };

    case "INVALID_INPUT":
      return {
        success: false,
        error: { code: "INVALID_INPUT", message: result.message },
      };

    case "CONFLICT":
      return {
        success: false,
        error: {
          code: "CONFLICT",
          message: "Deal has been modified by another operation",
          currentDeal: result.currentDeal,
        },
      };
  }
}

export async function updateStage(
  request: UpdateStageRequest,
): Promise<ApiResponse<Deal>> {
  try {
    const validationError = validateUpdateRequest(request);

    if (validationError) {
      return {
        success: false,
        error: validationError,
      };
    }

    await simulateNetwork(true);

    const response = await persistStageUpdate(request);

    if (response.success) {
      publishDealUpdates([response.data]);
    }

    return response;
  } catch (error) {
    return {
      success: false,
      error: handleApiError(error),
    };
  }
}

export async function bulkUpdateStage(
  request: BulkUpdateStageRequest,
): Promise<ApiResponse<BulkUpdateStageResult>> {
  try {
    if (!request.deals.length) {
      return {
        success: false,
        error: {
          code: "INVALID_INPUT",
          message: "At least one deal is required",
        },
      };
    }

    // Simulate network latency only once
    await simulateLatency();

    const results: BulkUpdateStageItemResult[] = [];
    const updatedDeals: Deal[] = [];
    const BROADCAST_BATCH_SIZE = 500;

    for (const item of request.deals) {
      const updateRequest: UpdateStageRequest = {
        dealId: item.dealId,
        expectedVersion: item.expectedVersion,
        stage: request.stage,
        updatedBy: request.updatedBy,
      };

      try {
        const validationError = validateUpdateRequest(updateRequest);

        if (validationError) {
          results.push({
            dealId: item.dealId,
            success: false,
            error: validationError,
          });

          continue;
        }

        // Individual network failure check
        if (shouldSaveFail()) {
          throw new NetworkError();
        }

        const response = await persistStageUpdate(updateRequest);

        results.push({
          dealId: item.dealId,
          ...response,
        });

        if (response.success) {
          updatedDeals.push(response.data);

          if (updatedDeals.length >= BROADCAST_BATCH_SIZE) {
            publishDealUpdates(updatedDeals.splice(0));
          }
        }
      } catch (error) {
        results.push({
          dealId: item.dealId,
          success: false,
          error: handleApiError(error),
        });
      }
    }

    if (updatedDeals.length > 0) {
      publishDealUpdates(updatedDeals.splice(0));
    }

    const successCount = results.filter((result) => result.success).length;

    return {
      success: true,
      data: {
        results,
        totalCount: results.length,
        successCount,
        failureCount: results.length - successCount,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: handleApiError(error),
    };
  }
}
