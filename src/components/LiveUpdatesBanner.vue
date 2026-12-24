<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";

export default defineComponent({
  computed: {
    ...mapStores(usePipelineStore),
    blocked(): boolean {
      return (
        this.pipelineStore.isLoading ||
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.hasPendingUpdates ||
        this.pipelineStore.searchInput !==
          this.pipelineStore.filters.searchQuery
      );
    },
  },
  methods: {
    refreshView() {
      this.pipelineStore.applyPendingViewUpdates();
      this.$nextTick(() => {
        if (document.activeElement === document.body)
          document.getElementById("deals-table-region")?.focus();
      });
    },
  },
});
</script>
<template>
  <aside
    class="live-banner"
    :class="{ available: pipelineStore.hasPendingViewUpdates }"
    aria-label="Live pipeline updates"
  >
    <span class="live-icon" aria-hidden="true">↻</span>
    <div class="message" role="status" aria-live="polite">
      <strong v-if="pipelineStore.hasPendingViewUpdates"
        >{{ pipelineStore.pendingViewUpdateCount.toLocaleString() }} updated
        deals</strong
      >
      <strong v-else>{{
        pipelineStore.isLiveSyncActive
          ? "Live updates connected"
          : "Live updates paused"
      }}</strong>
      <p v-if="pipelineStore.hasPendingViewUpdates">
        {{
          blocked
            ? "Finish the current save or search before refreshing."
            : "Saved values update in place. Refresh to update the order and filters."
        }}
      </p>
      <p v-else>
        New changes will appear without automatically reordering the table.
      </p>
    </div>
    <button
      type="button"
      :disabled="blocked || !pipelineStore.hasPendingViewUpdates"
      @click="refreshView"
    >
      Refresh view
    </button>
  </aside>
</template>
<style scoped>
.live-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 18px;
  min-height: 64px;
  box-sizing: border-box;
  background: #f8fafc;
  border-block: 1px solid #e2e8f0;
  color: #475569;
}
.live-banner.available {
  background: #f0fdfa;
  border-color: #99f6e4;
  color: #115e59;
}
.live-icon {
  border-radius: 8px;
  background: #ccfbf1;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  font-size: 20px;
}
.message {
  flex: 1;
  min-width: 180px;
  font-size: 13px;
}
.message p {
  font-size: 12px;
  line-height: 1.45;
  margin: 3px 0 0;
}
button {
  border: 1px solid #99f6e4;
  color: #115e59;
  background: #fff;
  min-height: 36px;
  padding: 7px 13px;
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  font-weight: 650;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
button:focus-visible {
  outline: 2px solid #0f766e;
  outline-offset: 3px;
}
</style>
