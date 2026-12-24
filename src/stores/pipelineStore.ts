import { defineStore } from "pinia";
import { shallowReactive, shallowRef } from "vue";
import { getDeals, updateStage, bulkUpdateStage } from "../services/mockApi";
import {
  normalizeDeal,
  projectDealChange,
  validateDealChange,
  isChangeSatisfied,
  isClosedStage,
  REOPEN_STAGE,
  type DealChange,
} from "../utils/dealRules";
import { filterDeals, sortDeals } from "../utils/filterDeals";
import { useUserStore } from "./userStore";
import { subscribeToUpdates } from "../services/liveSync";
import type { DealUpdateEvent } from "../services/liveSync";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  SEARCH_DEBOUNCE_MS,
  BULK_BATCH_SIZE,
  BULK_CONCURRENCY_LIMIT,
} from "../constants/pipeline";

import type { Deal, DealStage } from "../types/deal";
import type { DealFilters, DealSort, SortField } from "../types/filters";
import type {
  PendingStageUpdate,
  FailedStageUpdate,
  BulkOperationProgress,
  BulkOperationSummary,
  ConflictResolution,
  DealConflict,
} from "../types/pipeline";
import type { ApiError } from "../types/api";

function pendingChange(update: PendingStageUpdate): DealChange {
  return {
    stage: update.targetStage,
    nextFollowUpAt: update.nextFollowUpAt,
    reopen: update.reopen,
  };
}

function createDefaultFilters(): DealFilters {
  return {
    quickFilter: "all",
    searchQuery: "",
    stages: [],
    ownerIds: [],
    followUpDate: {
      from: null,
      to: null,
    },
    updatedDate: {
      from: null,
      to: null,
    },
  };
}

function createDefaultSort(): DealSort {
  return {
    field: "updatedAt",
    direction: "desc",
  };
}
let unsubscribeLiveUpdates: (() => void) | null = null;
let searchTimer: ReturnType<typeof setTimeout> | null = null;

export const usePipelineStore = defineStore("pipeline", {
  state: () => ({
    dealsById: shallowReactive(new Map<string, Deal>()),

    viewDealIds: shallowRef<string[]>([]),

    isLoading: false,
    error: null as string | null,

    filters: createDefaultFilters(),
    sort: createDefaultSort(),

    searchInput: "",

    currentPage: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    selectedDealIds: shallowReactive(new Set<string>()),
    pendingUpdates: shallowReactive(new Map<string, PendingStageUpdate>()),
    failedUpdates: shallowReactive(new Map<string, FailedStageUpdate>()),
    isBulkUpdating: false,
    bulkProgress: null as BulkOperationProgress | null,
    bulkSummary: null as BulkOperationSummary | null,
    isLiveSyncActive: false,

    pendingViewUpdateIds: shallowReactive(new Set<string>()),

    bufferedLiveDeals: shallowReactive(new Map<string, Deal>()),

    lastLiveUpdateAt: null as number | null,
  }),

  getters: {
    totalDeals(state): number {
      return state.dealsById.size;
    },

    allDeals(state): Deal[] {
      return Array.from(state.dealsById.values());
    },

    filteredCount(state): number {
      return state.viewDealIds.length;
    },

    totalPages(): number {
      return Math.max(1, Math.ceil(this.filteredCount / this.pageSize));
    },

    paginatedDealIds(state): string[] {
      const start = (state.currentPage - 1) * state.pageSize;

      return state.viewDealIds.slice(start, start + state.pageSize);
    },

    paginatedDeals(): Deal[] {
      const deals: Deal[] = [];

      for (const id of this.paginatedDealIds) {
        const confirmedDeal = this.dealsById.get(id);

        if (!confirmedDeal) continue;

        const pendingUpdate = this.pendingUpdates.get(id);

        deals.push(
          pendingUpdate
            ? projectDealChange(confirmedDeal, pendingChange(pendingUpdate))
            : confirmedDeal,
        );
      }

      return deals;
    },

    pageStart(): number {
      if (this.filteredCount === 0) return 0;

      return (this.currentPage - 1) * this.pageSize + 1;
    },

    pageEnd(): number {
      return Math.min(this.currentPage * this.pageSize, this.filteredCount);
    },

    selectedCount(state): number {
      return state.selectedDealIds.size;
    },

    selectedOnPageCount(): number {
      let count = 0;

      for (const id of this.paginatedDealIds) {
        if (this.selectedDealIds.has(id)) {
          count++;
        }
      }

      return count;
    },

    isCurrentPageSelected(): boolean {
      return (
        this.paginatedDealIds.length > 0 &&
        this.selectedOnPageCount === this.paginatedDealIds.length
      );
    },

    isCurrentPagePartiallySelected(): boolean {
      return (
        this.selectedOnPageCount > 0 &&
        this.selectedOnPageCount < this.paginatedDealIds.length
      );
    },

    areAllMatchingDealsSelected(): boolean {
      return (
        this.filteredCount > 0 &&
        this.selectedCount === this.filteredCount &&
        this.viewDealIds.every((id) => this.selectedDealIds.has(id))
      );
    },

    pendingUpdateCount(state): number {
      return state.pendingUpdates.size;
    },

    failedUpdateCount(state): number {
      return state.failedUpdates.size;
    },

    hasPendingUpdates(): boolean {
      return this.pendingUpdateCount > 0;
    },

    bulkProgressPercentage(): number {
      if (!this.bulkProgress) return 0;

      const { totalCount, processedCount } = this.bulkProgress;

      if (totalCount === 0) return 0;

      return Math.round((processedCount / totalCount) * 100);
    },

    canBulkMove(): boolean {
      return (
        !this.isLoading &&
        !this.isBulkUpdating &&
        this.selectedCount > 0 &&
        this.searchInput === this.filters.searchQuery
      );
    },
    pendingViewUpdateCount(state): number {
      return state.pendingViewUpdateIds.size;
    },

    hasPendingViewUpdates(): boolean {
      return this.pendingViewUpdateCount > 0;
    },

    conflictCount(state): number {
      let count = 0;

      for (const update of state.failedUpdates.values()) {
        if (update.error.code === "CONFLICT") {
          count++;
        }
      }

      return count;
    },

    hasConflicts(): boolean {
      return this.conflictCount > 0;
    },

    conflictDealIds(state): string[] {
      const dealIds: string[] = [];

      for (const update of state.failedUpdates.values()) {
        if (update.error.code === "CONFLICT") {
          dealIds.push(update.dealId);
        }
      }

      return dealIds;
    },
  },

  actions: {
    async loadDeals(): Promise<void> {
      if (this.isLoading || this.hasPendingUpdates || this.isBulkUpdating) {
        return;
      }

      this.isLoading = true;
      this.error = null;

      try {
        const response = await getDeals();

        if (!response.success) {
          this.error = response.error.message;
          return;
        }

        const nextDeals = new Map(response.data.map((deal) => [deal.id, deal]));

        // Preserve newer confirmed records during reload
        for (const existingDeal of this.dealsById.values()) {
          const fetchedDeal = nextDeals.get(existingDeal.id);

          if (!fetchedDeal || existingDeal.version > fetchedDeal.version) {
            nextDeals.set(existingDeal.id, existingDeal);
          }
        }

        this.dealsById = shallowReactive(nextDeals);

        this.flushBufferedLiveUpdates();

        this.clearSelection();
        this.rebuildView(true);
      } catch (error) {
        this.error =
          error instanceof Error ? error.message : "Failed to load deals";
      } finally {
        this.isLoading = false;

        // Preserve buffered events even if loading failed
        this.flushBufferedLiveUpdates();
      }
    },

    revalidateSelection(): void {
      if (this.selectedDealIds.size === 0) return;

      const validDealIds = new Set(this.viewDealIds);

      for (const dealId of this.selectedDealIds) {
        if (!validDealIds.has(dealId)) {
          this.selectedDealIds.delete(dealId);
        }
      }
    },

    getDeal(dealId: string): Deal | undefined {
      return this.dealsById.get(dealId);
    },
    rebuildView(resetPage = false): void {
      const userStore = useUserStore();

      const filtered = filterDeals(
        this.dealsById.values(),
        this.filters,
        userStore.currentUserId,
      );

      const sorted = sortDeals(filtered, this.sort);

      this.viewDealIds = sorted.map((deal) => deal.id);

      this.pendingViewUpdateIds.clear();

      this.revalidateSelection();

      if (resetPage) {
        this.currentPage = 1;
      } else {
        this.currentPage = Math.max(
          1,
          Math.min(this.currentPage, this.totalPages),
        );
      }
    },

    applyPendingViewUpdates(): void {
      if (this.isLoading || this.hasPendingUpdates || this.isBulkUpdating) {
        return;
      }

      if (!this.hasPendingViewUpdates) return;

      this.rebuildView(false);
    },

    reconcileLocalUpdates(dealIds: string[]): void {
      if (dealIds.length === 0) return;

      const userStore = useUserStore();

      const updatedDeals: Deal[] = [];

      for (const dealId of dealIds) {
        const deal = this.dealsById.get(dealId);

        if (deal) updatedDeals.push(deal);
      }

      const matchingDeals = filterDeals(
        updatedDeals,
        this.filters,
        userStore.currentUserId,
      );

      const matchingIds = new Set(matchingDeals.map((deal) => deal.id));

      const idsToRemove = new Set<string>();

      for (const dealId of dealIds) {
        if (!matchingIds.has(dealId)) {
          idsToRemove.add(dealId);
        }
      }

      if (idsToRemove.size > 0) {
        this.viewDealIds = this.viewDealIds.filter(
          (id) => !idsToRemove.has(id),
        );

        for (const dealId of idsToRemove) {
          this.selectedDealIds.delete(dealId);
        }
      }

      this.currentPage = Math.max(
        1,
        Math.min(this.currentPage, this.totalPages),
      );
    },
    setFilters(filters: Partial<DealFilters>): void {
      this.clearSelection();

      const quickFilter = filters.quickFilter ?? this.filters.quickFilter;
      const userId = useUserStore().currentUserId;
      const ownerIds =
        quickFilter === "my-deals"
          ? [userId]
          : filters.quickFilter !== undefined &&
              filters.quickFilter !== this.filters.quickFilter
            ? quickFilter === "all"
              ? []
              : [userId]
            : (filters.ownerIds ?? this.filters.ownerIds);

      this.filters = { ...this.filters, ...filters, ownerIds };
      this.rebuildView(true);
    },

    updateViewForCurrentUser(): void {
      this.cancelPendingSearch();
      this.setFilters({
        searchQuery: this.searchInput,
        ownerIds:
          this.filters.quickFilter === "all"
            ? this.filters.ownerIds
            : [useUserStore().currentUserId],
      });
    },

    cancelPendingSearch(): void {
      if (searchTimer !== null) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
    },

    setSearchQuery(query: string): void {
      this.searchInput = query;
      this.clearSelection();
      this.cancelPendingSearch();

      searchTimer = setTimeout(() => {
        searchTimer = null;

        this.setFilters({
          searchQuery: this.searchInput,
        });
      }, SEARCH_DEBOUNCE_MS);
    },

    resetFilters(): void {
      this.cancelPendingSearch();
      this.clearSelection();

      this.filters = createDefaultFilters();
      this.searchInput = "";

      this.rebuildView(true);
    },

    setSort(field: SortField): void {
      if (this.sort.field === field) {
        this.sort.direction = this.sort.direction === "asc" ? "desc" : "asc";
      } else {
        this.sort = {
          field,
          direction: "asc",
        };
      }

      this.rebuildView(true);
    },

    setPage(page: number): void {
      if (!Number.isSafeInteger(page)) return;

      this.currentPage = Math.max(1, Math.min(page, this.totalPages));
    },

    setPageSize(size: number): void {
      if (!PAGE_SIZE_OPTIONS.includes(size)) return;

      this.pageSize = size;
      this.currentPage = 1;
    },

    isDealSelected(dealId: string): boolean {
      return this.selectedDealIds.has(dealId);
    },

    toggleDealSelection(dealId: string): void {
      if (this.selectedDealIds.has(dealId)) {
        this.selectedDealIds.delete(dealId);
        return;
      }

      if (!this.dealsById.has(dealId)) return;

      this.selectedDealIds.add(dealId);
    },

    selectCurrentPage(): void {
      for (const id of this.paginatedDealIds) {
        this.selectedDealIds.add(id);
      }
    },

    deselectCurrentPage(): void {
      for (const id of this.paginatedDealIds) {
        this.selectedDealIds.delete(id);
      }
    },

    toggleCurrentPageSelection(): void {
      if (this.isCurrentPageSelected) {
        this.deselectCurrentPage();
      } else {
        this.selectCurrentPage();
      }
    },

    selectAllMatchingDeals(): void {
      this.selectedDealIds = shallowReactive(new Set(this.viewDealIds));
    },

    clearSelection(): void {
      this.selectedDealIds.clear();
    },

    getSelectedDealIds(): string[] {
      return Array.from(this.selectedDealIds);
    },

    getDisplayedDeal(dealId: string): Deal | undefined {
      const confirmedDeal = this.dealsById.get(dealId);

      if (!confirmedDeal) return undefined;

      const pendingUpdate = this.pendingUpdates.get(dealId);

      if (!pendingUpdate) return confirmedDeal;

      return projectDealChange(confirmedDeal, pendingChange(pendingUpdate));
    },

    isDealPending(dealId: string): boolean {
      return this.pendingUpdates.has(dealId);
    },

    getFailedUpdate(dealId: string): FailedStageUpdate | undefined {
      return this.failedUpdates.get(dealId);
    },

    applyConfirmedDeal(deal: Deal): boolean {
      const existingDeal = this.dealsById.get(deal.id);

      if (existingDeal && deal.version <= existingDeal.version) {
        return false;
      }

      this.dealsById.set(deal.id, normalizeDeal(deal));

      return true;
    },

    handleLiveUpdate(event: DealUpdateEvent): void {
      if (event.type !== "DEALS_UPDATED") return;

      let hasAcceptedUpdates = false;

      for (const deal of event.deals) {
        // Buffer updates received during data loading
        if (this.isLoading) {
          const bufferedDeal = this.bufferedLiveDeals.get(deal.id);

          if (!bufferedDeal || deal.version > bufferedDeal.version) {
            this.bufferedLiveDeals.set(deal.id, deal);
          }

          continue;
        }

        const wasApplied = this.applyConfirmedDeal(deal);

        if (!wasApplied) continue;

        hasAcceptedUpdates = true;

        this.pendingViewUpdateIds.add(deal.id);
      }

      if (hasAcceptedUpdates) {
        this.lastLiveUpdateAt = Date.now();
      }
    },

    async updateDealStage(
      dealId: string,
      targetStage: DealStage,
    ): Promise<boolean> {
      return this.saveDealChange(dealId, { stage: targetStage });
    },

    async updateDealFollowUp(
      dealId: string,
      nextFollowUpAt: string | null,
      expectedVersion: number,
    ): Promise<boolean> {
      return this.saveDealChange(dealId, { nextFollowUpAt }, expectedVersion);
    },

    async reopenDeal(
      dealId: string,
      nextFollowUpAt: string | null,
      expectedVersion: number,
    ): Promise<boolean> {
      return this.saveDealChange(
        dealId,
        { stage: REOPEN_STAGE, reopen: true, nextFollowUpAt },
        expectedVersion,
      );
    },

    async saveDealChange(
      dealId: string,
      change: DealChange,
      reviewedVersion?: number,
    ): Promise<boolean> {
      if (
        this.isLoading ||
        this.isBulkUpdating ||
        this.pendingUpdates.has(dealId)
      )
        return false;
      const deal = this.dealsById.get(dealId);
      if (!deal) return false;

      const pendingUpdate: PendingStageUpdate = {
        dealId,
        targetStage: change.stage,
        nextFollowUpAt: change.nextFollowUpAt,
        reopen: change.reopen,
        expectedVersion: reviewedVersion ?? deal.version,
        updatedBy: useUserStore().currentUserId,
      };

      if (pendingUpdate.expectedVersion !== deal.version) {
        this.failedUpdates.set(dealId, {
          ...pendingUpdate,
          error: {
            code: "CONFLICT",
            message: "Deal changed while you were editing",
            currentDeal: deal,
          },
        });
        return false;
      }

      const validationError = validateDealChange(deal, change);
      if (validationError) {
        this.failedUpdates.set(dealId, {
          ...pendingUpdate,
          error: { code: "INVALID_INPUT", message: validationError },
        });
        return false;
      }
      if (isChangeSatisfied(deal, change)) {
        this.failedUpdates.delete(dealId);
        return true;
      }

      this.failedUpdates.delete(dealId);
      this.pendingUpdates.set(dealId, pendingUpdate);

      try {
        const response = await updateStage({
          dealId,
          ...change,
          expectedVersion: pendingUpdate.expectedVersion,
          updatedBy: pendingUpdate.updatedBy,
        });

        if (response.success) {
          this.applyConfirmedDeal(response.data);
          this.reconcileLocalUpdates([dealId]);
          return true;
        }

        if (response.error.code === "CONFLICT" && response.error.currentDeal) {
          const wasApplied = this.applyConfirmedDeal(
            response.error.currentDeal,
          );
          if (wasApplied) {
            this.pendingViewUpdateIds.add(dealId);
          }
        }

        this.failedUpdates.set(dealId, {
          ...pendingUpdate,
          error: response.error,
        });

        return false;
      } catch (error) {
        const apiError: ApiError = {
          code: "STORAGE_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "An unexpected error occurred",
        };

        this.failedUpdates.set(dealId, {
          ...pendingUpdate,
          error: apiError,
        });

        return false;
      } finally {
        this.pendingUpdates.delete(dealId);
      }
    },

    async retryDealUpdate(dealId: string): Promise<boolean> {
      if (this.isLoading || this.isBulkUpdating) return false;
      const failedUpdate = this.failedUpdates.get(dealId);

      if (!failedUpdate) return false;

      if (this.pendingUpdates.has(dealId)) {
        return false;
      }

      const userStore = useUserStore();

      if (failedUpdate.updatedBy !== userStore.currentUserId) {
        return false;
      }

      const errorCode = failedUpdate.error.code;

      if (errorCode !== "NETWORK_FAILURE" && errorCode !== "STORAGE_ERROR") {
        return false;
      }

      const currentDeal = this.dealsById.get(dealId);

      if (!currentDeal) return false;

      if (isChangeSatisfied(currentDeal, pendingChange(failedUpdate))) {
        this.failedUpdates.delete(dealId);
        return true;
      }

      if (currentDeal.version !== failedUpdate.expectedVersion) {
        this.failedUpdates.set(dealId, {
          ...failedUpdate,
          error: {
            code: "CONFLICT",
            message: "Deal has changed since the previous save attempt",
            currentDeal,
          },
        });

        return false;
      }

      return this.saveDealChange(
        dealId,
        pendingChange(failedUpdate),
        failedUpdate.expectedVersion,
      );
    },

    startLiveSync(): void {
      if (unsubscribeLiveUpdates) return;

      unsubscribeLiveUpdates = subscribeToUpdates((event) => {
        this.handleLiveUpdate(event);
      });

      this.isLiveSyncActive = true;
    },

    stopLiveSync(): void {
      if (unsubscribeLiveUpdates) {
        unsubscribeLiveUpdates();
        unsubscribeLiveUpdates = null;
      }

      this.isLiveSyncActive = false;
    },

    flushBufferedLiveUpdates(): void {
      let hasAcceptedUpdates = false;

      for (const deal of this.bufferedLiveDeals.values()) {
        const wasApplied = this.applyConfirmedDeal(deal);

        if (wasApplied) {
          hasAcceptedUpdates = true;

          this.pendingViewUpdateIds.add(deal.id);
        }
      }

      this.bufferedLiveDeals.clear();

      if (hasAcceptedUpdates) {
        this.lastLiveUpdateAt = Date.now();
      }
    },

    dismissFailedUpdate(dealId: string): void {
      const failure = this.failedUpdates.get(dealId);
      if (
        this.isBulkUpdating ||
        this.pendingUpdates.has(dealId) ||
        failure?.updatedBy !== useUserStore().currentUserId ||
        failure?.error.code === "CONFLICT"
      )
        return;
      this.failedUpdates.delete(dealId);
    },

    async bulkMoveDeals(
      targetStage: DealStage,
      dealIds?: string[],
    ): Promise<BulkOperationSummary | null> {
      if (this.isBulkUpdating || this.isLoading) {
        return null;
      }

      if (this.searchInput !== this.filters.searchQuery) {
        return null;
      }

      const selectedIds = Array.from(
        new Set(dealIds ?? this.getSelectedDealIds()),
      );
      if (selectedIds.length === 0) return null;

      const userStore = useUserStore();
      const updatedBy = userStore.currentUserId;

      const eligibleUpdates: PendingStageUpdate[] = [];
      const failedDealIds: string[] = [];
      const successfulDealIds: string[] = [];

      const matchingSelectedIds = new Set(
        filterDeals(
          selectedIds
            .map((id) => this.dealsById.get(id))
            .filter((deal): deal is Deal => deal !== undefined),
          this.filters,
          updatedBy,
        ).map((deal) => deal.id),
      );

      this.isBulkUpdating = true;
      this.bulkSummary = null;

      this.bulkProgress = {
        totalCount: selectedIds.length,
        processedCount: 0,
        successCount: 0,
        failureCount: 0,
        skippedCount: 0,
      };

      try {
        // Step 1: Validate selected deals and acquire locks
        for (const dealId of selectedIds) {
          const deal = this.dealsById.get(dealId);

          if (
            !deal ||
            (dealIds === undefined && !matchingSelectedIds.has(dealId)) ||
            deal.stage === targetStage ||
            isClosedStage(deal.stage) ||
            this.pendingUpdates.has(dealId) ||
            (dealIds === undefined && this.failedUpdates.has(dealId)) ||
            this.failedUpdates.get(dealId)?.error.code === "CONFLICT"
          ) {
            this.bulkProgress.skippedCount++;
            this.bulkProgress.processedCount++;

            continue;
          }

          const pendingUpdate: PendingStageUpdate = {
            dealId,
            targetStage,
            expectedVersion: deal.version,
            updatedBy,
          };

          this.failedUpdates.delete(dealId);

          this.pendingUpdates.set(dealId, pendingUpdate);

          eligibleUpdates.push(pendingUpdate);
        }

        // Step 2: Divide eligible updates into batches
        const batches: PendingStageUpdate[][] = [];

        for (let i = 0; i < eligibleUpdates.length; i += BULK_BATCH_SIZE) {
          batches.push(eligibleUpdates.slice(i, i + BULK_BATCH_SIZE));
        }

        // Step 3: Process batches with limited concurrency
        let nextBatchIndex = 0;

        const worker = async (): Promise<void> => {
          while (nextBatchIndex < batches.length) {
            const batchIndex = nextBatchIndex++;
            const batch = batches[batchIndex];

            if (!batch) continue;

            const failedIds = await this.processBulkBatch(
              batch,
              targetStage,
              updatedBy,
            );

            failedDealIds.push(...failedIds);
          }
        };

        const workerCount = Math.min(BULK_CONCURRENCY_LIMIT, batches.length);

        await Promise.all(Array.from({ length: workerCount }, () => worker()));

        const failedIds = new Set(failedDealIds);

        for (const update of eligibleUpdates) {
          if (!failedIds.has(update.dealId)) {
            successfulDealIds.push(update.dealId);
          }
        }

        this.reconcileLocalUpdates(successfulDealIds);

        // Step 4: Create final summary
        const summary: BulkOperationSummary = {
          ...this.bulkProgress,
          targetStage,
          failedDealIds,
        };

        this.bulkSummary = summary;

        return summary;
      } finally {
        for (const update of eligibleUpdates) {
          if (this.pendingUpdates.get(update.dealId) === update) {
            this.pendingUpdates.delete(update.dealId);
          }
        }

        this.isBulkUpdating = false;
      }
    },

    async processBulkBatch(
      batch: PendingStageUpdate[],
      targetStage: DealStage,
      updatedBy: string,
    ): Promise<string[]> {
      const failedIds: string[] = [];

      try {
        const response = await bulkUpdateStage({
          stage: targetStage,
          updatedBy,
          deals: batch.map((update) => ({
            dealId: update.dealId,
            expectedVersion: update.expectedVersion,
          })),
        });

        if (!response.success) {
          for (const update of batch) {
            this.recordBulkFailure(update, response.error);

            failedIds.push(update.dealId);
          }

          return failedIds;
        }

        const resultsById = new Map(
          response.data.results.map((result) => [result.dealId, result]),
        );

        for (const update of batch) {
          const result = resultsById.get(update.dealId);

          if (result?.success) {
            this.applyConfirmedDeal(result.data);

            if (this.bulkProgress) {
              this.bulkProgress.successCount++;
              this.bulkProgress.processedCount++;
            }

            this.selectedDealIds.delete(update.dealId);
          } else {
            const error: ApiError = result
              ? result.error
              : {
                  code: "STORAGE_ERROR",
                  message: "Missing bulk update result",
                };

            this.recordBulkFailure(update, error);

            failedIds.push(update.dealId);
          }

          if (this.pendingUpdates.get(update.dealId) === update) {
            this.pendingUpdates.delete(update.dealId);
          }
        }

        return failedIds;
      } catch (error) {
        const apiError: ApiError = {
          code: "STORAGE_ERROR",
          message:
            error instanceof Error ? error.message : "Bulk update failed",
        };

        for (const update of batch) {
          if (this.pendingUpdates.get(update.dealId) !== update) {
            continue;
          }

          this.recordBulkFailure(update, apiError);

          failedIds.push(update.dealId);
        }

        return failedIds;
      } finally {
        for (const update of batch) {
          if (this.pendingUpdates.get(update.dealId) === update) {
            this.pendingUpdates.delete(update.dealId);
          }
        }
      }
    },

    recordBulkFailure(update: PendingStageUpdate, error: ApiError): void {
      if (this.pendingUpdates.get(update.dealId) !== update) {
        return;
      }

      if (error.code === "CONFLICT" && error.currentDeal) {
        const wasApplied = this.applyConfirmedDeal(error.currentDeal);
        if (wasApplied) {
          this.pendingViewUpdateIds.add(update.dealId);
        }
      }

      this.failedUpdates.set(update.dealId, {
        ...update,
        error,
      });

      this.pendingUpdates.delete(update.dealId);

      if (this.bulkProgress) {
        this.bulkProgress.failureCount++;
        this.bulkProgress.processedCount++;
      }
    },
    async retryFailedBulkUpdates(): Promise<BulkOperationSummary | null> {
      if (this.isBulkUpdating || this.isLoading || !this.bulkSummary) {
        return null;
      }

      const userStore = useUserStore();

      const targetStage = this.bulkSummary.targetStage;
      const retryableIds: string[] = [];

      for (const dealId of this.bulkSummary.failedDealIds) {
        const failedUpdate = this.failedUpdates.get(dealId);

        const currentDeal = this.dealsById.get(dealId);

        if (!failedUpdate || !currentDeal || this.pendingUpdates.has(dealId)) {
          continue;
        }

        if (
          failedUpdate.updatedBy !== userStore.currentUserId ||
          failedUpdate.targetStage !== targetStage ||
          failedUpdate.reopen ||
          failedUpdate.nextFollowUpAt !== undefined
        ) {
          continue;
        }

        if (
          failedUpdate.error.code !== "NETWORK_FAILURE" &&
          failedUpdate.error.code !== "STORAGE_ERROR"
        ) {
          continue;
        }

        if (currentDeal.stage === targetStage) {
          this.failedUpdates.delete(dealId);
          this.selectedDealIds.delete(dealId);

          continue;
        }

        if (currentDeal.version !== failedUpdate.expectedVersion) {
          this.failedUpdates.set(dealId, {
            ...failedUpdate,
            error: {
              code: "CONFLICT",
              message: "Deal has changed since the previous save attempt",
              currentDeal,
            },
          });

          continue;
        }

        retryableIds.push(dealId);
      }

      if (retryableIds.length === 0) {
        return null;
      }

      return this.bulkMoveDeals(targetStage, retryableIds);
    },

    dismissBulkSummary(): void {
      if (this.isBulkUpdating) return;

      this.bulkSummary = null;
      this.bulkProgress = null;
    },

    getDealConflict(dealId: string): DealConflict | null {
      const failedUpdate = this.failedUpdates.get(dealId);

      if (!failedUpdate || failedUpdate.error.code !== "CONFLICT") {
        return null;
      }

      const currentDeal = this.dealsById.get(dealId);

      if (!currentDeal) return null;

      return {
        dealId,
        attemptedStage: failedUpdate.targetStage,
        attemptedFollowUp: failedUpdate.nextFollowUpAt,
        reopen: failedUpdate.reopen,
        expectedVersion: failedUpdate.expectedVersion,
        attemptedBy: failedUpdate.updatedBy,
        currentDeal,
      };
    },

    async resolveDealConflict(
      dealId: string,
      resolution: ConflictResolution,
      reviewedVersion: number,
    ): Promise<boolean> {
      if (this.isLoading || this.pendingUpdates.has(dealId)) {
        return false;
      }

      const conflict = this.getDealConflict(dealId);

      if (!conflict) return false;

      const userStore = useUserStore();

      if (conflict.attemptedBy !== userStore.currentUserId) {
        return false;
      }

      // Option 1: Keep the latest confirmed change
      if (resolution === "KEEP_LATEST") {
        this.failedUpdates.delete(dealId);

        return true;
      }

      if (resolution !== "APPLY_MY_CHANGE") {
        return false;
      }

      // Ensure the user reviewed the latest version, and apply only fields
      // originally requested (a date-only retry never overwrites the stage).
      if (conflict.currentDeal.version !== reviewedVersion) return false;

      const change: DealChange = {
        stage: conflict.attemptedStage,
        nextFollowUpAt: conflict.attemptedFollowUp,
        reopen: conflict.reopen,
      };
      if (isChangeSatisfied(conflict.currentDeal, change)) {
        this.failedUpdates.delete(dealId);
        return true;
      }
      if (validateDealChange(conflict.currentDeal, change)) return false;
      return this.saveDealChange(dealId, change, reviewedVersion);
    },
  },
});
