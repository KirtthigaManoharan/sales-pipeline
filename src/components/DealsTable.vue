<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import type { SortField } from "../types/filters";
import DealRow from "./DealRow.vue";
export default defineComponent({
  components: { DealRow },
  data: () => ({
    columns: [
      { label: "Deal / Company", field: "name" },
      { label: "Value", field: "value" },
      { label: "Licences", field: "licences" },
      { label: "Owner", field: null },
      { label: "Stage", field: "stage" },
      { label: "Follow-up", field: "nextFollowUpAt" },
      { label: "Last updated", field: "updatedAt" },
      { label: "Status", field: null },
    ] as { label: string; field: SortField | null }[],
  }),
  computed: {
    ...mapStores(usePipelineStore),
    disabled(): boolean {
      return (
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.isLoading ||
        this.pipelineStore.searchInput !==
          this.pipelineStore.filters.searchQuery
      );
    },
  },
  methods: {
    sort(field: SortField) {
      this.pipelineStore.setSort(field);
    },
    sortDirection(
      field: SortField | null,
    ): "ascending" | "descending" | "none" | undefined {
      if (!field) return undefined;
      return this.pipelineStore.sort.field === field
        ? this.pipelineStore.sort.direction === "asc"
          ? "ascending"
          : "descending"
        : "none";
    },
  },
});
</script>
<template>
  <div
    id="deals-table-region"
    class="table-region"
    tabindex="0"
    role="region"
    aria-label="Deals table, scroll to see all columns"
  >
    <table>
      <caption class="sr-only">
        Sales deals. Use column buttons to sort and checkboxes to select.
      </caption>
      <thead>
        <tr>
          <th scope="col" class="check-cell">
            <input
              type="checkbox"
              aria-label="Select all deals on this page"
              :checked="pipelineStore.isCurrentPageSelected"
              :indeterminate.prop="pipelineStore.isCurrentPagePartiallySelected"
              :disabled="disabled || !pipelineStore.paginatedDealIds.length"
              @change="pipelineStore.toggleCurrentPageSelection()"
            />
          </th>
          <th
            v-for="column in columns"
            :key="column.label"
            scope="col"
            :aria-sort="sortDirection(column.field)"
          >
            <button
              v-if="column.field"
              type="button"
              :disabled="disabled"
              @click="sort(column.field)"
            >
              {{ column.label }}
              <span aria-hidden="true">{{
                pipelineStore.sort.field === column.field
                  ? pipelineStore.sort.direction === "asc"
                    ? "↑"
                    : "↓"
                  : "↕"
              }}</span></button
            ><span v-else>{{ column.label }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <DealRow
          v-for="deal in pipelineStore.paginatedDeals"
          :key="deal.id"
          :deal="deal"
        />
        <tr v-if="!pipelineStore.paginatedDeals.length">
          <td colspan="9" class="empty">
            <strong>No matching deals</strong>
            <p>Try changing your search or filters.</p>
            <button
              type="button"
              :disabled="disabled"
              @click="pipelineStore.resetFilters()"
            >
              Clear filters
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
<style scoped>
.table-region {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: auto;
  max-height: 62vh;
  min-height: 180px;
  border-top: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
}

table {
  width: 100%;
  min-width: 1240px;
  border-collapse: separate;
  border-spacing: 0;
  text-align: left;
}

th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #f8fafc;
  padding: 10px 14px;
  color: #475569;
  font-size: 12px;
  font-weight: 650;
  white-space: nowrap;
  border-bottom: 1px solid var(--color-border);
}

th button {
  border: 0;
  padding: 0;
  min-height: 28px;
  background: transparent;
  font-size: inherit;
  font-weight: inherit;
  color: inherit;
}

th button span {
  margin-left: 4px;
  color: #64748b;
}

.check-cell {
  width: 44px;
  text-align: center;
}

input[type="checkbox"] {
  width: 16px;
  height: 16px;
  min-height: 0;
  accent-color: var(--color-primary);
}

.empty {
  padding: 48px 20px;
  text-align: center;
}

.empty p {
  margin: 8px 0 16px;
  color: var(--color-muted);
  font-size: 13px;
}
</style>
