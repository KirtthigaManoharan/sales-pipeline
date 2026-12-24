<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import type { FailedStageUpdate } from "../types/pipeline";
import StyledSelect from "./StyledSelect.vue";

const ISSUE_PAGE_SIZE = 10;
const ISSUE_FILTER_OPTIONS = [
  { value: "all", label: "All issues" },
  { value: "conflict", label: "Conflicts only" },
  { value: "failed", label: "Other failed saves" },
] as const;

export default defineComponent({
  components: { StyledSelect },
  emits: { "review-conflict": (dealId: string) => Boolean(dealId) },
  data() {
    return {
      page: 1,
      issueFilterOptions: ISSUE_FILTER_OPTIONS,
      filter: "all" as "all" | "conflict" | "failed",
      notice: "",
      retrying: false,
    };
  },
  computed: {
    ...mapStores(usePipelineStore, useUserStore),
    ownFailures(): FailedStageUpdate[] {
      return Array.from(this.pipelineStore.failedUpdates.values()).filter(
        (update) => update.updatedBy === this.userStore.currentUserId,
      );
    },
    conflictCount(): number {
      return this.ownFailures.filter(
        (update) => update.error.code === "CONFLICT",
      ).length;
    },
    hiddenCount(): number {
      return this.pipelineStore.failedUpdateCount - this.ownFailures.length;
    },
    filteredFailures(): FailedStageUpdate[] {
      return this.ownFailures.filter(
        (update) =>
          this.filter === "all" ||
          (this.filter === "conflict"
            ? update.error.code === "CONFLICT"
            : update.error.code !== "CONFLICT"),
      );
    },
    totalPages(): number {
      return Math.max(
        1,
        Math.ceil(this.filteredFailures.length / ISSUE_PAGE_SIZE),
      );
    },
    visibleFailures(): FailedStageUpdate[] {
      return this.filteredFailures.slice(
        (this.page - 1) * ISSUE_PAGE_SIZE,
        this.page * ISSUE_PAGE_SIZE,
      );
    },
    blocked(): boolean {
      return (
        this.retrying ||
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.isLoading
      );
    },
  },
  watch: {
    totalPages(value: number) {
      this.page = Math.min(this.page, value);
    },
    filter() {
      this.page = 1;
    },
    "userStore.currentUserId"() {
      this.page = 1;
      this.filter = "all";
      this.notice = "";
    },
  },
  methods: {
    changeIssueFilter(value: string) {
      if (value === "all" || value === "conflict" || value === "failed") {
        this.filter = value;
      }
    },
    dealLabel(id: string): string {
      const deal = this.pipelineStore.getDeal(id);
      return deal ? deal.name + " · " + deal.company : id;
    },
    isRetryable(failure: FailedStageUpdate): boolean {
      return (
        failure.error.code === "NETWORK_FAILURE" ||
        failure.error.code === "STORAGE_ERROR"
      );
    },
    requestLabel(failure: FailedStageUpdate): string {
      const parts: string[] = [];
      if (failure.targetStage)
        parts.push(
          failure.reopen
            ? `Reopen to ${failure.targetStage}`
            : failure.targetStage,
        );
      if (failure.nextFollowUpAt !== undefined)
        parts.push(
          failure.nextFollowUpAt
            ? `Follow-up: ${new Date(failure.nextFollowUpAt).toLocaleDateString()}`
            : "Clear follow-up",
        );
      return parts.join(" · ");
    },
    errorLabel(failure: FailedStageUpdate): string {
      switch (failure.error.code) {
        case "CONFLICT":
          return "Changed by another update";
        case "NETWORK_FAILURE":
          return "Network failure";
        case "STORAGE_ERROR":
          return "Storage failure";
        default:
          return failure.error.message;
      }
    },
    async retry(id: string) {
      if (this.blocked || this.pipelineStore.isDealPending(id)) return;
      this.retrying = true;
      this.notice = "";
      try {
        const saved = await this.pipelineStore.retryDealUpdate(id);
        this.notice = saved
          ? "Save confirmed."
          : "Still not saved. Check the current error.";
      } catch {
        this.notice = "Retry failed. Check the current error and try again.";
      } finally {
        this.retrying = false;
        // The retry button may have disappeared when the issue was resolved.
        this.$nextTick(() => {
          if (document.activeElement !== document.body) return;
          (
            document.getElementById("save-issues-heading") ??
            document.querySelector<HTMLElement>(".table-region")
          )?.focus();
        });
      }
    },
    review(id: string) {
      if (!this.blocked) this.$emit("review-conflict", id);
    },
    dismiss(id: string) {
      // Explicitly discard an unsaved non-conflict request, never a committed deal.
      if (this.blocked) return;
      this.pipelineStore.dismissFailedUpdate(id);
      this.notice = "Unsaved request discarded.";
      this.$nextTick(() =>
        (
          document.getElementById("save-issues-heading") ??
          document.querySelector<HTMLElement>(".table-region")
        )?.focus(),
      );
    },
  },
});
</script>

<template>
  <p class="sr-only" role="status">
    {{
      ownFailures.length
        ? `${ownFailures.length} unresolved save issues, ${conflictCount} conflicts`
        : ""
    }}
  </p>
  <section
    v-if="
      ownFailures.length ||
      hiddenCount ||
      notice ||
      pipelineStore.hasPendingUpdates
    "
    class="issues"
    aria-label="Save issues and pending saves"
  >
    <p
      v-if="pipelineStore.hasPendingUpdates && !pipelineStore.isBulkUpdating"
      role="status"
      class="pending"
    >
      Saving {{ pipelineStore.pendingUpdateCount.toLocaleString() }} deal(s)…
    </p>
    <details v-if="ownFailures.length || hiddenCount">
      <summary id="save-issues-heading">
        <span class="warning-mark" aria-hidden="true">!</span>
        <strong>Save issues</strong>
        <span class="error-count"
          >{{ ownFailures.length.toLocaleString() }} unresolved</span
        >
        <span v-if="conflictCount" class="conflict-count"
          >{{ conflictCount.toLocaleString() }} conflicts</span
        >
      </summary>
      <div class="issues-body">
        <p>
          Failed changes are not saved. Retry recoverable errors or review
          conflicts, even if the deals are on another page.
        </p>
        <p v-if="hiddenCount">
          {{ hiddenCount.toLocaleString() }} issue(s) belong to another
          salesperson in this tab. Switch to that salesperson to review them.
        </p>
        <template v-if="ownFailures.length">
          <div class="filter-line">
            <div class="issue-filter">
              <span>Show</span>
              <StyledSelect
                variant="plain"
                :value="filter"
                :options="issueFilterOptions"
                accessible-label="Filter save issues"
                @change="changeIssueFilter"
              />
            </div>
            <span
              >{{ filteredFailures.length.toLocaleString() }} matching
              issues</span
            >
          </div>
          <ul class="issue-list">
            <li v-for="failure in visibleFailures" :key="failure.dealId">
              <div class="issue-description">
                <strong>{{ dealLabel(failure.dealId) }}</strong>
                <span
                  >{{ failure.dealId }} · Requested:
                  {{ failure.targetStage }}</span
                >
                <span class="reason">{{ errorLabel(failure) }}</span>
              </div>
              <button
                v-if="failure.error.code === 'CONFLICT'"
                type="button"
                :disabled="
                  blocked || pipelineStore.isDealPending(failure.dealId)
                "
                :aria-label="`Review conflict for ${failure.dealId}`"
                @click="review(failure.dealId)"
              >
                Review conflict
              </button>
              <button
                v-else-if="isRetryable(failure)"
                type="button"
                :disabled="
                  blocked || pipelineStore.isDealPending(failure.dealId)
                "
                :aria-label="`Retry save for ${failure.dealId}`"
                @click="retry(failure.dealId)"
              >
                Retry save
              </button>
              <button
                v-if="failure.error.code !== 'CONFLICT'"
                type="button"
                :disabled="
                  blocked || pipelineStore.isDealPending(failure.dealId)
                "
                :aria-label="`Discard unsaved request for ${failure.dealId}`"
                @click="dismiss(failure.dealId)"
              >
                Discard request
              </button>
            </li>
          </ul>
          <p v-if="!visibleFailures.length">No issues match this filter.</p>
          <div v-if="totalPages > 1" class="issue-pagination">
            <button type="button" :disabled="page <= 1" @click="page--">
              Previous
            </button>
            <span>Page {{ page }} of {{ totalPages }}</span>
            <button
              type="button"
              :disabled="page >= totalPages"
              @click="page++"
            >
              Next
            </button>
          </div>
        </template>
      </div>
    </details>
    <div v-if="notice" class="notice" role="status">
      {{ notice }} <button type="button" @click="notice = ''">Dismiss</button>
    </div>
  </section>
</template>
<style scoped>
.issues {
  margin: 10px 18px;
  font-size: 13px;
}
.pending {
  color: #334155;
  margin: 0 0 8px;
  padding: 8px 12px;
  background: #f8fafc;
  border-radius: 6px;
}
details {
  border: 1px solid #fed7aa;
  background: #fff7ed;
  border-radius: 8px;
  color: #9a3412;
}
summary {
  cursor: pointer;
  padding: 10px 12px;
  min-height: 36px;
}
summary strong {
  margin-right: 8px;
}
.warning-mark {
  display: inline-grid;
  place-items: center;
  margin-right: 6px;
  width: 20px;
  height: 20px;
  background: #ffedd5;
  border-radius: 50%;
  font-weight: 700;
}
.error-count,
.conflict-count {
  display: inline-block;
  margin: 4px 6px 0 0;
  font-size: 12px;
}
.conflict-count {
  color: #991b1b;
}
.issues-body {
  padding: 0 12px 12px;
  color: #334155;
}
.issues-body p {
  font-size: 12px;
  line-height: 1.5;
  margin: 0 0 10px;
  color: #64748b;
}
.filter-line,
.issue-pagination,
.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  justify-content: space-between;
  font-size: 12px;
}
.issue-filter {
  display: flex;
  align-items: center;
  gap: 8px;
}
.issue-filter :deep(.styled-select-trigger) {
  min-height: 32px;
}
.issue-list {
  list-style: none;
  margin: 8px 0;
  padding: 0;
  background: #fff;
  border: 1px solid #f1e1d3;
  border-radius: 7px;
}
.issue-list li {
  display: flex;
  align-items: end;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 20px;
  padding: 10px 12px;
}
.issue-list li + li {
  border-top: 1px solid #e2e8f0;
}
.issue-description {
  display: grid;
  gap: 3px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.issue-description span {
  font-size: 12px;
  color: #64748b;
}
.issue-description .reason {
  color: #b91c1c;
}
button {
  font: inherit;
  font-size: 12px;
  min-height: 32px;
  padding: 6px 10px;
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  color: #1d4ed8;
  font-weight: 600;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
button:focus-visible,
summary:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}
.notice {
  margin-top: 8px;
  padding: 8px 10px;
  border: 1px solid #dbe4f0;
  border-radius: 7px;
  background: #f8fafc;
  color: #334155;
}
</style>
