import { defineStore } from "pinia";
import { shallowReactive, shallowRef } from "vue";

import { getDeals } from "../services/mockApi";
import { filterDeals, sortDeals } from "../utils/filterDeals";
import { useUserStore } from "./userStore";

import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  SEARCH_DEBOUNCE_MS,
} from "../constants/pipeline";

import type { Deal } from "../types/deal";

import type { DealFilters, DealSort, SortField } from "../types/filters";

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
        const deal = this.dealsById.get(id);

        if (deal) deals.push(deal);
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
  },

  actions: {
    async loadDeals(): Promise<void> {
      this.isLoading = true;
      this.error = null;

      try {
        const response = await getDeals();

        if (!response.success) {
          this.error = response.error.message;
          return;
        }

        this.dealsById = shallowReactive(
          new Map(response.data.map((deal) => [deal.id, deal])),
        );
        this.clearSelection();
        this.rebuildView(true);
      } catch (error) {
        this.error =
          error instanceof Error ? error.message : "Failed to load deals";
      } finally {
        this.isLoading = false;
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

      if (resetPage) {
        this.currentPage = 1;
      } else {
        this.currentPage = Math.min(this.currentPage, this.totalPages);
      }
    },

    setFilters(filters: Partial<DealFilters>): void {
      this.clearSelection();

      this.filters = {
        ...this.filters,
        ...filters,
      };

      this.rebuildView(true);
    },

    cancelPendingSearch(): void {
      if (searchTimer !== null) {
        clearTimeout(searchTimer);
        searchTimer = null;
      }
    },

    setSearchQuery(query: string): void {
      this.searchInput = query;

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
  },
});
