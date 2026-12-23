<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import { PAGE_SIZE_OPTIONS } from "../constants/pipeline";
export default defineComponent({
  data: () => ({ sizes: PAGE_SIZE_OPTIONS }),
  computed: {
    ...mapStores(usePipelineStore),
    disabled(): boolean {
      return this.pipelineStore.isLoading || this.pipelineStore.isBulkUpdating;
    },
  },
  methods: {
    changeSize(event: Event) {
      this.pipelineStore.setPageSize(
        Number((event.target as HTMLSelectElement).value),
      );
    },
  },
});
</script>
<template>
  <nav class="pagination" aria-label="Deals pagination">
    <span class="range" role="status"
      >Showing {{ pipelineStore.pageStart.toLocaleString() }}–{{
        pipelineStore.pageEnd.toLocaleString()
      }}
      of {{ pipelineStore.filteredCount.toLocaleString() }} deals</span
    >
    <div class="controls">
      <label
        >Rows per page
        <select
          :value="pipelineStore.pageSize"
          :disabled="disabled"
          @change="changeSize"
        >
          <option v-for="size in sizes" :key="size" :value="size">
            {{ size }}
          </option>
        </select></label
      >
      <button
        type="button"
        aria-label="First page"
        :disabled="disabled || pipelineStore.currentPage === 1"
        @click="pipelineStore.setPage(1)"
      >
        «
      </button>
      <button
        type="button"
        aria-label="Previous page"
        :disabled="disabled || pipelineStore.currentPage === 1"
        @click="pipelineStore.setPage(pipelineStore.currentPage - 1)"
      >
        ‹
      </button>
      <span class="page"
        >{{ pipelineStore.currentPage }} / {{ pipelineStore.totalPages }}</span
      >
      <button
        type="button"
        aria-label="Next page"
        :disabled="
          disabled || pipelineStore.currentPage === pipelineStore.totalPages
        "
        @click="pipelineStore.setPage(pipelineStore.currentPage + 1)"
      >
        ›
      </button>
      <button
        type="button"
        aria-label="Last page"
        :disabled="
          disabled || pipelineStore.currentPage === pipelineStore.totalPages
        "
        @click="pipelineStore.setPage(pipelineStore.totalPages)"
      >
        »
      </button>
    </div>
  </nav>
</template>
<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 20px;
  font-size: 12px;
  color: #475569;
}
.controls,
.controls label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.controls label {
  margin-right: 8px;
}
.controls select {
  border: 1px solid var(--color-border);
  border-radius: 6px;
  padding: 4px 8px;
  background: white;
  color: var(--color-text);
  min-height: 32px;
}
.controls button {
  width: 32px;
  min-height: 32px;
  padding: 0;
  font-size: 19px;
  line-height: 1;
}
.page {
  min-width: 66px;
  text-align: center;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
