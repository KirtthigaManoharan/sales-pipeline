<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";

import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import { PIPELINE_STAGES } from "../constants/pipeline";

import type { DealStage } from "../types/deal";
import type { QuickFilter, DateRange } from "../types/filters";
import StyledSelect from "./StyledSelect.vue";
import { STAGE_OPTIONS } from "../constants/stageSelectOptions";

export default defineComponent({
  name: "DealFilters",
  components: { StyledSelect },

  data() {
    return {
      showAdvancedFilters: false,
      pendingQuickFilter: null as QuickFilter | null,
      quickFilters: [
        { label: "All Deals", value: "all" },
        { label: "My Deals", value: "my-deals" },
        { label: "Due Today", value: "due-today" },
        { label: "Overdue", value: "overdue" },
      ] as { label: string; value: QuickFilter }[],

      stages: PIPELINE_STAGES,

      followUpDraft: {
        from: null,
        to: null,
      } as DateRange,

      updatedDraft: {
        from: null,
        to: null,
      } as DateRange,

      dateError: null as string | null,
    };
  },

  computed: {
    ...mapStores(usePipelineStore, useUserStore),

    isDisabled(): boolean {
      return this.pipelineStore.isLoading || this.pipelineStore.isBulkUpdating;
    },

    selectedOwner(): string {
      return this.pipelineStore.filters.quickFilter === "my-deals"
        ? this.userStore.currentUserId
        : (this.pipelineStore.filters.ownerIds[0] ?? "");
    },

    selectedStage(): string {
      return this.pipelineStore.filters.stages[0] ?? "";
    },

    activeDateFilterCount(): number {
      const { followUpDate, updatedDate } = this.pipelineStore.filters;

      return (
        Number(Boolean(followUpDate.from || followUpDate.to)) +
        Number(Boolean(updatedDate.from || updatedDate.to))
      );
    },

    hasActiveFilters(): boolean {
      const filters = this.pipelineStore.filters;

      return (
        filters.quickFilter !== "all" ||
        Boolean(this.pipelineStore.searchInput) ||
        filters.ownerIds.length > 0 ||
        filters.stages.length > 0 ||
        this.activeDateFilterCount > 0
      );
    },

    stageFilterOptions() {
      return [
        {
          value: "__all__",
          label: "All stages",
          color: "#64748b",
          background: "#ffffff",
        },
        ...STAGE_OPTIONS,
      ];
    },

    ownerFilterOptions() {
      return [
        {
          value: "__all__",
          label: "All owners",
          initials: "A",
        },
        ...this.userStore.users.map((user) => ({
          value: user.id,
          label: user.name,
          initials: user.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join("")
            .toUpperCase(),
        })),
      ];
    },
  },

  methods: {
    async changeQuickFilter(filter: QuickFilter): Promise<void> {
      if (
        this.pendingQuickFilter ||
        this.pipelineStore.filters.quickFilter === filter ||
        this.pipelineStore.isLoading ||
        this.pipelineStore.isBulkUpdating
      ) {
        return;
      }

      this.pendingQuickFilter = filter;

      try {
        await this.$nextTick();

        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });

        if (this.pipelineStore.isLoading || this.pipelineStore.isBulkUpdating) {
          return;
        }

        this.pipelineStore.setFilters({
          quickFilter: filter,
        });

        await this.$nextTick();
      } finally {
        this.pendingQuickFilter = null;
      }
    },

    handleSearch(event: Event): void {
      const target = event.target as HTMLInputElement;

      this.pipelineStore.setSearchQuery(target.value);
    },

    clearSearch(): void {
      this.pipelineStore.cancelPendingSearch();
      this.pipelineStore.searchInput = "";

      this.pipelineStore.setFilters({
        searchQuery: "",
      });
    },

    handleOwnerChange(value: string): void {
      if (this.pipelineStore.filters.quickFilter === "my-deals") return;
      this.pipelineStore.setFilters({
        ownerIds: value === "__all__" ? [] : [value],
      });
    },

    handleStageChange(value: string): void {
      this.pipelineStore.setFilters({
        stages: value === "__all__" ? [] : [value as DealStage],
      });
    },

    toggleAdvancedFilters(): void {
      if (this.showAdvancedFilters) {
        this.showAdvancedFilters = false;
        return;
      }

      this.followUpDraft = {
        ...this.pipelineStore.filters.followUpDate,
      };

      this.updatedDraft = {
        ...this.pipelineStore.filters.updatedDate,
      };

      this.dateError = null;
      this.showAdvancedFilters = true;
    },

    isValidDateRange(range: DateRange): boolean {
      return !range.from || !range.to || range.from <= range.to;
    },

    applyDateFilters(): void {
      this.dateError = null;

      if (!this.isValidDateRange(this.followUpDraft)) {
        this.dateError =
          "Follow-up start date must be before or equal to the end date.";
        return;
      }

      if (!this.isValidDateRange(this.updatedDraft)) {
        this.dateError =
          "Last updated start date must be before or equal to the end date.";
        return;
      }

      this.pipelineStore.setFilters({
        followUpDate: { ...this.followUpDraft },
        updatedDate: { ...this.updatedDraft },
      });

      this.showAdvancedFilters = false;
    },

    clearDateFilters(): void {
      this.followUpDraft = {
        from: null,
        to: null,
      };

      this.updatedDraft = {
        from: null,
        to: null,
      };

      this.applyDateFilters();
    },

    resetAllFilters(): void {
      this.pipelineStore.resetFilters();

      this.followUpDraft = {
        from: null,
        to: null,
      };

      this.updatedDraft = {
        from: null,
        to: null,
      };

      this.dateError = null;
      this.showAdvancedFilters = false;
    },

    formatDate(date: string): string {
      return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    },

    formatDateRange(range: DateRange): string {
      if (range.from && range.to) {
        return `${this.formatDate(range.from)} – ${this.formatDate(range.to)}`;
      }

      if (range.from) {
        return `From ${this.formatDate(range.from)}`;
      }

      if (range.to) {
        return `Until ${this.formatDate(range.to)}`;
      }

      return "Any date";
    },
  },
});
</script>

<template>
  <section class="deal-filters" aria-label="Deal filters">
    <!-- Quick filters -->
    <div class="quick-filters" role="group" aria-label="Quick filters">
      <button
        v-for="filter in quickFilters"
        :key="filter.value"
        type="button"
        class="quick-filter"
        :class="{
          active: pipelineStore.filters.quickFilter === filter.value,
        }"
        :aria-pressed="pipelineStore.filters.quickFilter === filter.value"
        :disabled="isDisabled"
        @click="changeQuickFilter(filter.value)"
      >
        {{ filter.label }}
      </button>
      <span class="quick-filter-loading-slot" role="status" aria-live="polite">
        <span
          v-if="pendingQuickFilter"
          class="quick-filter-spinner"
          aria-hidden="true"
        ></span>

        <span class="sr-only">
          {{ pendingQuickFilter ? "Updating deals…" : "" }}
        </span>
      </span>
    </div>

    <!-- Search and primary filters -->
    <div class="filter-toolbar">
      <div class="search-field">
        <svg
          class="search-icon"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-4-4" />
        </svg>

        <input
          type="text"
          placeholder="Search deals, companies, IDs..."
          aria-label="Search deals"
          autocomplete="off"
          :value="pipelineStore.searchInput"
          :disabled="isDisabled"
          @input="handleSearch"
        />

        <button
          v-if="pipelineStore.searchInput"
          type="button"
          class="clear-search"
          aria-label="Clear search"
          :disabled="isDisabled"
          @click="clearSearch"
        >
          &times;
        </button>
      </div>

      <div class="select-field">
        <span class="filter-label">Owner</span>

        <StyledSelect
          variant="user"
          :value="selectedOwner || '__all__'"
          :options="ownerFilterOptions"
          accessibleLabel="Filter by owner"
          :disabled="
            isDisabled || pipelineStore.filters.quickFilter === 'my-deals'
          "
          @change="handleOwnerChange"
        />
      </div>

      <div class="select-field">
        <span class="filter-label">Stage</span>

        <StyledSelect
          variant="stage"
          :value="selectedStage || '__all__'"
          :options="stageFilterOptions"
          accessibleLabel="Filter by stage"
          :disabled="pipelineStore.isLoading || pipelineStore.isBulkUpdating"
          @change="handleStageChange"
        />
      </div>

      <button
        type="button"
        class="advanced-filter-button"
        :class="{ active: showAdvancedFilters }"
        :aria-expanded="showAdvancedFilters"
        aria-controls="advanced-date-filters"
        :disabled="isDisabled"
        @click="toggleAdvancedFilters"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M7 12h10M10 18h4" />
        </svg>

        Filters

        <span v-if="activeDateFilterCount" class="filter-count">
          {{ activeDateFilterCount }}
        </span>
      </button>

      <button
        type="button"
        class="clear-all-button"
        :disabled="isDisabled || !hasActiveFilters"
        @click="resetAllFilters"
      >
        Clear all
      </button>
    </div>

    <!-- Advanced date filters -->
    <form
      v-if="showAdvancedFilters"
      id="advanced-date-filters"
      class="advanced-filters"
      @submit.prevent="applyDateFilters"
    >
      <div class="advanced-heading">
        <h3>Advanced filters</h3>
        <p>Find deals using specific date ranges.</p>
      </div>

      <fieldset :disabled="isDisabled">
        <legend>Follow-up date</legend>

        <div class="date-range">
          <label>
            From
            <input
              v-model="followUpDraft.from"
              type="date"
              :max="followUpDraft.to || undefined"
            />
          </label>

          <label>
            To
            <input
              v-model="followUpDraft.to"
              type="date"
              :min="followUpDraft.from || undefined"
            />
          </label>
        </div>
      </fieldset>

      <fieldset :disabled="isDisabled">
        <legend>Last updated date</legend>

        <div class="date-range">
          <label>
            From
            <input
              v-model="updatedDraft.from"
              type="date"
              :max="updatedDraft.to || undefined"
            />
          </label>

          <label>
            To
            <input
              v-model="updatedDraft.to"
              type="date"
              :min="updatedDraft.from || undefined"
            />
          </label>
        </div>
      </fieldset>

      <p v-if="dateError" class="date-error" role="alert">
        {{ dateError }}
      </p>

      <div class="advanced-actions">
        <button type="button" :disabled="isDisabled" @click="clearDateFilters">
          Clear dates
        </button>

        <button type="button" @click="showAdvancedFilters = false">
          Cancel
        </button>

        <button type="submit" class="primary-button" :disabled="isDisabled">
          Apply filters
        </button>
      </div>
    </form>

    <!-- Active date filter chips -->
    <div v-if="activeDateFilterCount" class="active-filters">
      <div
        v-if="
          pipelineStore.filters.followUpDate.from ||
          pipelineStore.filters.followUpDate.to
        "
        class="filter-chip"
      >
        Follow-up:
        {{ formatDateRange(pipelineStore.filters.followUpDate) }}

        <button
          type="button"
          aria-label="Remove follow-up date filter"
          :disabled="isDisabled"
          @click="
            pipelineStore.setFilters({
              followUpDate: { from: null, to: null },
            });
            showAdvancedFilters = false;
          "
        >
          &times;
        </button>
      </div>

      <div
        v-if="
          pipelineStore.filters.updatedDate.from ||
          pipelineStore.filters.updatedDate.to
        "
        class="filter-chip"
      >
        Updated:
        {{ formatDateRange(pipelineStore.filters.updatedDate) }}

        <button
          type="button"
          aria-label="Remove last updated date filter"
          :disabled="isDisabled"
          @click="
            pipelineStore.setFilters({
              updatedDate: { from: null, to: null },
            });
            showAdvancedFilters = false;
          "
        >
          &times;
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.deal-filters {
  padding: 0 20px 18px;
}

.quick-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 14px 0;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--color-border);
}

.quick-filter {
  min-height: 34px;
  padding: 8px 15px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #475569;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.quick-filter:hover:not(:disabled) {
  background: #f1f5f9;
}

.quick-filter.active,
.quick-filter.active:hover:not(:disabled) {
  color: white;
  background: var(--color-primary);
}

.filter-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 16px;
}

.search-field {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 280px;
  min-width: 0;
}

.search-icon {
  position: absolute;
  left: 12px;
  color: var(--color-muted);
  pointer-events: none;
}

.search-field input {
  width: 100%;
  height: 40px;
  padding: 0 35px 0 39px;
  border: 1px solid var(--color-border);
  border-radius: 7px;
  background: white;
  color: var(--color-text);
  font-size: 13px;
}

.search-field input::placeholder {
  color: #64748b;
}

.clear-search {
  position: absolute;
  right: 6px;
  display: grid;
  place-items: center;
  min-height: 28px;
  width: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-muted);
  font-size: 21px;
}

.select-field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 10px;
  border: 1px solid var(--color-border);
  border-radius: 7px;
  background: white;
}

.select-field .filter-label {
  font-size: 12px;
  color: var(--color-muted);
  font-weight: 500;
}

.select-field select {
  max-width: 155px;
  min-height: 32px;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.advanced-filter-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 40px;
  font-size: 13px;
  font-weight: 600;
}

.advanced-filter-button.active {
  color: var(--color-primary);
  border-color: var(--color-primary);
  background: #eff6ff;
}

.filter-count {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 10px;
  color: white;
  background: var(--color-primary);
  font-size: 10px;
}

.clear-all-button {
  border: 0;
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.advanced-filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  margin-top: 16px;
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: #f8fafc;
}

.advanced-heading,
.advanced-actions,
.date-error {
  grid-column: 1 / -1;
}

.advanced-heading h3 {
  font-size: 15px;
}

.advanced-heading p {
  margin-top: 5px;
  font-size: 12px;
  color: var(--color-muted);
}

fieldset {
  min-width: 0;
  padding: 0;
  margin: 0;
  border: 0;
}

legend {
  margin-bottom: 12px;
  padding: 0;
  font-size: 13px;
  font-weight: 600;
}

.date-range {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.date-range label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--color-muted);
  font-size: 12px;
}

.date-range input {
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: white;
  color: var(--color-text);
  font-size: 13px;
}

.advanced-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}

.advanced-actions button {
  font-size: 13px;
  font-weight: 500;
}

.date-error {
  font-size: 13px;
  color: var(--color-danger);
}

.active-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.filter-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px 3px 10px;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 500;
}

.filter-chip button {
  min-height: 26px;
  width: 26px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 17px;
}

.quick-filter-loading-slot {
  display: inline-grid;
  place-items: center;
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  vertical-align: middle;
  margin-left: 3px;
}

.quick-filter-spinner {
  width: 13px;
  height: 13px;
  box-sizing: border-box;
  border: 2px solid #dbeafe;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: quick-filter-spin 0.8s linear infinite;
}

@keyframes quick-filter-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .quick-filter-spinner {
    animation: none;
  }
}

@media (max-width: 768px) {
  .advanced-filters {
    grid-template-columns: 1fr;
  }

  .search-field {
    flex-basis: 100%;
  }

  .deal-filters {
    padding: 0 14px 14px;
  }
}

@media (max-width: 420px) {
  .date-range {
    grid-template-columns: 1fr;
  }

  .select-field {
    flex: 1 1 100%;
    justify-content: space-between;
  }
}
</style>
