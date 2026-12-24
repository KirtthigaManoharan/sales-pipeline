<script lang="ts">
import { trapDialogFocus } from "../utils/dialogFocus";
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import { isClosedStage } from "../utils/dealRules";
import { PIPELINE_STAGES } from "../constants/pipeline";
import type { DealStage } from "../types/deal";
import StyledSelect from "./StyledSelect.vue";
import { STAGE_OPTIONS } from "../constants/stageSelectOptions";

export default defineComponent({
  components: { StyledSelect },
  data() {
    return {
      stageOptions: STAGE_OPTIONS,
      targetStage: "" as DealStage | "",
      snapshotTarget: "" as DealStage | "",
      snapshotVersions: new Map<string, number>(),
      snapshotActor: "",
      snapshotFilters: "",
      snapshotAlreadyThere: 0,
      snapshotClosed: 0,
      dialogError: "",
      actionNotice: "",
      isSubmitting: false,
    };
  },
  computed: {
    ...mapStores(usePipelineStore, useUserStore),
    count(): number {
      return this.pipelineStore.selectedCount;
    },
    busy(): boolean {
      return (
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.isLoading ||
        this.isSubmitting
      );
    },
    selectedConflictCount(): number {
      let count = 0;
      // Only inspect existing failures, rather than scan the whole dataset.
      for (const failure of this.pipelineStore.failedUpdates.values()) {
        if (
          failure.error.code === "CONFLICT" &&
          this.pipelineStore.selectedDealIds.has(failure.dealId)
        )
          count++;
      }
      return count;
    },
    canReview(): boolean {
      return (
        this.pipelineStore.canBulkMove &&
        !this.busy &&
        Boolean(this.targetStage) &&
        !this.selectedConflictCount
      );
    },
    retryableCount(): number {
      const summary = this.pipelineStore.bulkSummary;
      if (!summary) return 0;
      let count = 0;
      for (const id of summary.failedDealIds) {
        const failure = this.pipelineStore.getFailedUpdate(id);
        if (
          failure &&
          failure.updatedBy === this.userStore.currentUserId &&
          failure.targetStage === summary.targetStage &&
          !failure.reopen &&
          failure.nextFollowUpAt === undefined &&
          (failure.error.code === "NETWORK_FAILURE" ||
            failure.error.code === "STORAGE_ERROR")
        )
          count++;
      }
      return count;
    },
  },
  methods: {
    trapDialogFocus,
    number(value: number): string {
      return value.toLocaleString();
    },
    changeTargetStage(value: string) {
      if (!this.busy && PIPELINE_STAGES.includes(value as DealStage)) {
        this.targetStage = value as DealStage;
      }
    },
    selectAll() {
      this.pipelineStore.selectAllMatchingDeals();
      this.actionNotice = "";
      this.$nextTick(() => {
        if (document.activeElement === document.body)
          this.$refs.destination instanceof HTMLElement &&
            this.$refs.destination
              .querySelector<HTMLElement>('[role="combobox"]')
              ?.focus();
      });
    },
    clearSelection() {
      this.pipelineStore.clearSelection();
      this.$nextTick(() => {
        if (document.activeElement === document.body)
          document.getElementById("deals-table-region")?.focus();
      });
    },
    dismissSummary() {
      this.pipelineStore.dismissBulkSummary();
      this.$nextTick(() => {
        if (document.activeElement === document.body)
          document.getElementById("deals-table-region")?.focus();
      });
    },
    openConfirmation() {
      if (!this.canReview || !this.targetStage) return;
      const versions = new Map<string, number>();
      let alreadyThere = 0;
      let closed = 0;
      for (const id of this.pipelineStore.getSelectedDealIds()) {
        const deal = this.pipelineStore.getDeal(id);
        if (!deal) {
          this.actionNotice =
            "Selection changed. Clear and select the deals again.";
          return;
        }
        versions.set(id, deal.version);
        if (deal.stage === this.targetStage) alreadyThere++;
        else if (isClosedStage(deal.stage)) closed++;
      }
      this.snapshotVersions = versions;
      this.snapshotTarget = this.targetStage;
      this.snapshotActor = this.userStore.currentUserId;
      this.snapshotFilters = JSON.stringify(this.pipelineStore.filters);
      this.snapshotAlreadyThere = alreadyThere;
      this.snapshotClosed = closed;
      this.dialogError = "";
      this.actionNotice = "";
      const dialog = this.$refs.confirmDialog as HTMLDialogElement;
      if (!dialog.open) dialog.showModal();
    },
    closeConfirmation() {
      const dialog = this.$refs.confirmDialog as HTMLDialogElement;
      if (dialog.open) dialog.close();
    },
    afterDialogClose() {
      this.snapshotVersions = new Map();
      this.dialogError = "";
      // The opener may disappear once the operation completes.
      if (this.pipelineStore.isBulkUpdating || !this.count) {
        this.$nextTick(() =>
          (
            (this.$refs.operationRegion as HTMLElement | undefined) ??
            document.querySelector<HTMLElement>(".table-region")
          )?.focus(),
        );
      }
    },
    validateSnapshot(): boolean {
      if (
        !this.canReview ||
        !this.snapshotTarget ||
        this.snapshotTarget !== this.targetStage
      )
        return false;
      if (
        this.snapshotActor !== this.userStore.currentUserId ||
        this.snapshotFilters !== JSON.stringify(this.pipelineStore.filters)
      )
        return false;
      if (this.snapshotVersions.size !== this.count) return false;
      for (const [id, version] of this.snapshotVersions) {
        if (
          !this.pipelineStore.selectedDealIds.has(id) ||
          this.pipelineStore.getDeal(id)?.version !== version
        )
          return false;
      }
      return true;
    },
    async confirmMove() {
      if (!this.validateSnapshot()) {
        this.dialogError =
          "The selected deals or their versions changed. Close this dialog and review the selection again.";
        return;
      }
      const target = this.snapshotTarget;
      if (!target) return;
      this.isSubmitting = true;
      this.closeConfirmation();
      try {
        // Use the default selection path: the store revalidates current filters.
        const summary = await this.pipelineStore.bulkMoveDeals(target);
        if (!summary)
          this.actionNotice =
            "Move could not start. Check the selection and try again.";
        else this.targetStage = "";
      } catch {
        this.actionNotice =
          "The move was interrupted. Check save issues and current stages before trying again.";
      } finally {
        this.isSubmitting = false;
      }
    },
    async retryFailures() {
      if (this.busy || !this.retryableCount) return;
      this.isSubmitting = true;
      this.actionNotice = "";
      try {
        const summary = await this.pipelineStore.retryFailedBulkUpdates();
        if (!summary)
          this.actionNotice =
            "No failed saves could be retried. Check save issues for conflicts or already updated deals.";
      } catch {
        this.actionNotice =
          "Retry was interrupted. Check save issues before retrying.";
      } finally {
        this.isSubmitting = false;
      }
    },
  },
});
</script>

<template>
  <div v-if="count && !pipelineStore.isBulkUpdating" class="bulk-bar">
    <div class="selection">
      <span class="selection-mark" aria-hidden="true">✓</span>
      <div>
        <strong>{{ number(count) }} selected</strong>
        <span v-if="pipelineStore.areAllMatchingDealsSelected" class="caption"
          >All matching deals</span
        >
        <span v-else class="caption"
          >{{ number(pipelineStore.selectedOnPageCount) }} on this page</span
        >
      </div>
      <button
        v-if="
          !pipelineStore.areAllMatchingDealsSelected &&
          pipelineStore.isCurrentPageSelected
        "
        type="button"
        class="text-button"
        :disabled="
          busy ||
          pipelineStore.searchInput !== pipelineStore.filters.searchQuery
        "
        @click="selectAll"
      >
        Select all {{ number(pipelineStore.filteredCount) }} matching deals
      </button>
    </div>
    <div class="actions">
      <div ref="destination" class="bulk-destination">
        <StyledSelect
          variant="stage"
          :value="targetStage"
          :options="stageOptions"
          accessible-label="Destination stage for selected deals"
          placeholder="Choose stage"
          :disabled="busy"
          @change="changeTargetStage"
        />
      </div>
      <button
        type="button"
        class="primary"
        :disabled="!canReview"
        @click="openConfirmation"
      >
        Move to stage
      </button>
      <button
        type="button"
        class="text-button"
        :disabled="busy"
        @click="clearSelection"
      >
        Clear
      </button>
    </div>
    <p v-if="selectedConflictCount" class="caution">
      Resolve {{ number(selectedConflictCount) }} selected conflict(s) in Save
      issues, or deselect those deals before moving.
    </p>
  </div>
  <section
    v-if="
      pipelineStore.isBulkUpdating || pipelineStore.bulkSummary || actionNotice
    "
    ref="operationRegion"
    class="operation"
    tabindex="-1"
    aria-label="Bulk move status"
  >
    <template v-if="pipelineStore.isBulkUpdating && pipelineStore.bulkProgress">
      <div class="operation-heading">
        <strong>Moving deals…</strong>
        <span>{{ pipelineStore.bulkProgressPercentage }}%</span>
      </div>
      <progress
        :value="pipelineStore.bulkProgress.processedCount"
        :max="pipelineStore.bulkProgress.totalCount || 1"
        aria-label="Bulk move progress"
      ></progress>
      <div class="statistics">
        <span
          >{{ number(pipelineStore.bulkProgress.processedCount) }} /
          {{ number(pipelineStore.bulkProgress.totalCount) }} processed</span
        >
        <span class="success"
          >{{ number(pipelineStore.bulkProgress.successCount) }} saved</span
        >
        <span class="danger"
          >{{ number(pipelineStore.bulkProgress.failureCount) }} failed</span
        >
        <span
          >{{ number(pipelineStore.bulkProgress.skippedCount) }} skipped</span
        >
      </div>
      <p class="caption">Keep this tab open until saves finish.</p>
    </template>
    <template v-else-if="pipelineStore.bulkSummary">
      <div class="operation-heading" role="status">
        <strong>{{
          pipelineStore.bulkSummary.failureCount
            ? "Move finished with save issues"
            : "Move finished"
        }}</strong>
        <span>Destination: {{ pipelineStore.bulkSummary.targetStage }}</span>
      </div>
      <div class="statistics">
        <span class="success"
          >{{ number(pipelineStore.bulkSummary.successCount) }} saved</span
        >
        <span class="danger"
          >{{ number(pipelineStore.bulkSummary.failureCount) }} failed</span
        >
        <span
          >{{ number(pipelineStore.bulkSummary.skippedCount) }} skipped</span
        >
      </div>
      <p class="caption" v-if="pipelineStore.bulkSummary.skippedCount">
        Skipped deals were closed, already in the destination stage,
        unavailable, pending, unresolved, or no longer matched your filters.
      </p>
      <div class="actions summary-actions">
        <button
          v-if="retryableCount"
          type="button"
          class="secondary"
          :disabled="
            busy ||
            pipelineStore.searchInput !== pipelineStore.filters.searchQuery
          "
          @click="retryFailures"
        >
          Retry {{ number(retryableCount) }} failed saves
        </button>
        <span v-if="pipelineStore.bulkSummary.failureCount" class="caption"
          >Review remaining problems in Save issues below.</span
        >
        <button
          type="button"
          class="text-button"
          :disabled="busy"
          @click="dismissSummary"
        >
          Dismiss summary
        </button>
      </div>
    </template>
    <p v-if="actionNotice" role="status" class="caution">
      {{ actionNotice }}
      <button type="button" class="text-button" @click="actionNotice = ''">
        Dismiss
      </button>
    </p>
  </section>

  <dialog
    @keydown="trapDialogFocus"
    ref="confirmDialog"
    class="confirm-dialog"
    aria-labelledby="bulk-confirm-title"
    @close="afterDialogClose"
  >
    <h2 id="bulk-confirm-title">
      Move {{ number(snapshotVersions.size) }}
      {{ snapshotVersions.size === 1 ? "deal" : "deals" }}?
    </h2>
    <p>
      The selected deals may be in different stages. Each eligible deal will
      move to the same destination.
    </p>
    <div class="destination">
      <span>Destination stage</span><strong>{{ snapshotTarget }}</strong>
    </div>
    <p v-if="snapshotAlreadyThere">
      {{ number(snapshotAlreadyThere) }} already in this stage will be skipped.
    </p>
    <p v-if="snapshotClosed">
      {{ number(snapshotClosed) }} other closed deals will be skipped. Reopen
      individually to change them.
    </p>
    <p
      v-if="snapshotTarget === 'Won' || snapshotTarget === 'Lost'"
      class="warning"
    >
      This will close the eligible deals and clear their follow-up dates. Verify
      the selection before proceeding.
    </p>
    <p class="caption">
      Your current filters stay in place; deals that no longer match will leave
      the view. Failed saves can be retried.
    </p>
    <p v-if="dialogError" role="alert" class="caution">{{ dialogError }}</p>
    <div class="dialog-actions">
      <button
        autofocus
        type="button"
        class="secondary"
        @click="closeConfirmation"
      >
        Cancel
      </button>
      <button
        type="button"
        class="primary"
        :disabled="isSubmitting || Boolean(dialogError)"
        @click="confirmMove"
      >
        Confirm move
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.bulk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  background: #eff6ff;
  border-block: 1px solid #bfdbfe;
  color: #1e3a8a;
}
.selection,
.actions,
.statistics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.selection-mark {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  background: #dbeafe;
  border-radius: 8px;
  font-weight: 700;
}
.selection strong,
.caption {
  display: block;
}
.caption {
  font-size: 12px;
  color: #64748b;
  line-height: 1.5;
}
button {
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  min-height: 36px;
  border-radius: 7px;
  padding: 7px 12px;
}
.bulk-destination :deep(.styled-select-trigger) {
  width: 158px;
  min-height: 36px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
}
.secondary {
  background: #fff;
  border: 1px solid #cbd5e1;
  color: #334155;
}
.primary {
  background: #2563eb;
  color: #fff;
  border: 1px solid #2563eb;
}
.text-button {
  background: transparent;
  border: 0;
  color: #1d4ed8;
  padding-inline: 6px;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
button:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}
.operation {
  margin: 12px 18px;
  padding: 14px 16px;
  border: 1px solid #dbe4f0;
  background: #f8fafc;
  border-radius: 9px;
  display: grid;
  gap: 10px;
  font-size: 13px;
}
.operation-heading {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  color: #1e293b;
}
.operation p,
.bulk-bar p {
  margin: 0;
}
progress {
  width: 100%;
  height: 9px;
  accent-color: #2563eb;
  display: block;
}
.statistics {
  gap: 14px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}
.success {
  color: #166534;
}
.danger {
  color: #b91c1c;
}
.caution {
  color: #9a3412;
  font-size: 12px;
  flex-basis: 100%;
}
.confirm-dialog {
  width: min(470px, calc(100vw - 32px));
  max-height: 90vh;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 24px;
  color: #0f172a;
  background: #fff;
  box-shadow: 0 24px 80px #0f172a33;
  margin: auto;
}
.confirm-dialog::backdrop {
  background: #0f172a80;
}
.confirm-dialog h2 {
  font-size: 20px;
  margin: 0 0 12px;
}
.confirm-dialog p {
  font-size: 13px;
  line-height: 1.6;
  margin: 12px 0;
}
.destination {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  background: #eff6ff;
  padding: 14px;
  border-radius: 8px;
  font-size: 13px;
  color: #1e40af;
}
.warning {
  background: #fff7ed;
  padding: 10px;
  border-radius: 6px;
  color: #9a3412;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
</style>
