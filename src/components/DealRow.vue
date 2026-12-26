<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import type { Deal, DealStage } from "../types/deal";
import StageSelect from "./StageSelect.vue";
import DealEditDialog from "./DealEditDialog.vue";
import { isClosedStage } from "../utils/dealRules";
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});
export default defineComponent({
  components: { StageSelect, DealEditDialog },
  data: () => ({
    editor: null as null | {
      mode: "follow-up" | "reopen";
      version: number;
      initialDate: string | null;
    },
    editorOpener: null as HTMLElement | null,
  }),
  props: { deal: { type: Object as PropType<Deal>, required: true } },
  computed: {
    ...mapStores(usePipelineStore, useUserStore),
    pending(): boolean {
      return this.pipelineStore.isDealPending(this.deal.id);
    },
    failure() {
      return this.pipelineStore.getFailedUpdate(this.deal.id);
    },
    selected(): boolean {
      return this.pipelineStore.isDealSelected(this.deal.id);
    },
    ownerName(): string {
      return (
        this.userStore.users.find((user) => user.id === this.deal.ownerId)
          ?.name ?? "Unknown"
      );
    },
    canRetry(): boolean {
      return (
        !this.pending &&
        !this.pipelineStore.isBulkUpdating &&
        this.failure?.updatedBy === this.userStore.currentUserId &&
        ["NETWORK_FAILURE", "STORAGE_ERROR"].includes(this.failure.error.code)
      );
    },
    closed(): boolean {
      return isClosedStage(this.deal.stage);
    },
    editDisabled(): boolean {
      return (
        this.pending ||
        this.pipelineStore.isBulkUpdating ||
        Boolean(this.failure)
      );
    },
    followUpOverdue(): boolean {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return Boolean(
        this.deal.nextFollowUpAt &&
        new Date(this.deal.nextFollowUpAt) < today &&
        !["Won", "Lost"].includes(this.deal.stage),
      );
    },
  },
  methods: {
    money(value: number) {
      return currency.format(value);
    },
    date(value: string | null) {
      return value ? dateFormat.format(new Date(value)) : "—";
    },
    openEditor(mode: "follow-up" | "reopen") {
      if (this.editDisabled || (mode === "reopen") !== this.closed) return;
      this.editorOpener =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      this.editor = {
        mode,
        version: this.deal.version,
        initialDate: this.deal.nextFollowUpAt,
      };
    },
    closeEditor() {
      this.editor = null;
    },
    async saveEdit(date: string | null) {
      const editor = this.editor;
      if (!editor) return;
      const opener = this.editorOpener;
      try {
        if (editor.mode === "reopen") {
          await this.pipelineStore.reopenDeal(
            this.deal.id,
            date,
            editor.version,
          );
        } else {
          await this.pipelineStore.updateDealFollowUp(
            this.deal.id,
            date,
            editor.version,
          );
        }
      } finally {
        await this.$nextTick();
        this.restoreFocus(opener);
      }
    },
    time(value: string): string {
      return new Date(value).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      });
    },
    async move(stage: DealStage) {
      const focusedElement =
        (this.$el as HTMLElement).querySelector<HTMLElement>(
          '[role="combobox"]',
        ) ?? document.activeElement;

      try {
        await this.pipelineStore.updateDealStage(this.deal.id, stage);
      } finally {
        await this.$nextTick();
        this.restoreFocus(focusedElement);
      }
    },
    async retry() {
      const focusedElement = document.activeElement;

      try {
        await this.pipelineStore.retryDealUpdate(this.deal.id);
      } finally {
        await this.$nextTick();
        this.restoreFocus(focusedElement);
      }
    },
    restoreFocus(element: Element | null) {
      // Do not interrupt someone who has already navigated away.
      if (document.activeElement !== document.body) {
        return;
      }

      if (
        element instanceof HTMLElement &&
        element.isConnected &&
        !element.matches(":disabled")
      ) {
        element.focus();
        return;
      }

      // When an action becomes disabled, prefer the row's next useful
      // action. Fall back to the table region if the row left the view.
      const row = this.$el as HTMLElement;
      const next = row.isConnected
        ? row.querySelector<HTMLElement>(
            'button.retry:not(:disabled), button.row-link:not(:disabled), [role="combobox"]:not(:disabled)',
          )
        : null;
      if (next) next.focus();
      else document.getElementById("deals-table-region")?.focus();
    },
  },
});
</script>
<template>
  <tr :class="{ selected }">
    <td class="check-cell">
      <input
        type="checkbox"
        :checked="selected"
        :disabled="pipelineStore.isBulkUpdating || pending"
        :aria-label="`Select ${deal.name}, ${deal.id}`"
        @change="pipelineStore.toggleDealSelection(deal.id)"
      />
    </td>
    <td>
      <div class="deal-name">{{ deal.name }}</div>
      <div class="secondary">{{ deal.company }} · {{ deal.id }}</div>
    </td>
    <td class="money">{{ money(deal.value) }}</td>
    <td class="licences">{{ deal.licences.toLocaleString("en-IN") }}</td>
    <td>
      <span class="owner">{{ ownerName }}</span>
    </td>
    <td>
      <StageSelect
        :stage="deal.stage"
        :deal-name="`${deal.name}, ${deal.id}`"
        :disabled="editDisabled || closed"
        @change="move"
      />
      <button
        v-if="closed"
        type="button"
        class="row-link"
        :disabled="editDisabled"
        :aria-label="`Reopen deal ${deal.id}`"
        @click="openEditor('reopen')"
      >
        Reopen
      </button>
    </td>
    <td :class="{ overdue: followUpOverdue }">
      <span v-if="closed" class="secondary">—</span>
      <button
        v-else
        type="button"
        class="follow-up-button"
        :disabled="editDisabled"
        :aria-label="`Edit follow-up for ${deal.id}: ${date(deal.nextFollowUpAt)}`"
        @click="openEditor('follow-up')"
      >
        {{ deal.nextFollowUpAt ? date(deal.nextFollowUpAt) : "Set date" }}
        <span aria-hidden="true" class="edit-mark">✎</span>
      </button>
      <span v-if="followUpOverdue" class="secondary overdue due-info">Overdue</span>
      <DealEditDialog
        v-if="editor"
        :deal-name="deal.name"
        :deal-id="deal.id"
        :mode="editor.mode"
        :initial-date="editor.initialDate"
        @save="saveEdit"
        @close="closeEditor"
      />
    </td>
    <td>
      <time
        :datetime="deal.updatedAt"
        :title="new Date(deal.updatedAt).toLocaleString()"
      >
        {{ date(deal.updatedAt) }}
        <span class="secondary">{{ time(deal.updatedAt) }}</span>
      </time>
    </td>
    <td class="status-cell">
      <span v-if="pending" class="saving"
        ><span class="spinner" aria-hidden="true"></span> Saving…</span
      >
      <template v-else-if="failure"
        ><span class="failed" :title="failure.error.message">{{
          failure.error.code === "CONFLICT" ? "Conflict" : "Save failed"
        }}</span
        ><button
          v-if="canRetry"
          class="retry"
          type="button"
          :aria-label="`Retry save for ${deal.name}`"
          @click="retry"
        >
          Retry
        </button></template
      >
      <span v-else class="saved">✓ Saved</span>
    </td>
  </tr>
</template>
<style scoped>
td {
  padding: 12px 14px;
  border-bottom: 1px solid #e2e8f0;
  font-size: 12px;
  vertical-align: middle;
  white-space: nowrap;
}
tr:hover {
  background: #f8fafc;
}
tr.selected {
  background: #eff6ff;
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
  cursor: pointer;
}
.deal-name {
  font-weight: 650;
  color: #0f172a;
  max-width: 245px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.secondary {
  display: block;
  color: var(--color-muted);
  font-size: 11px;
  margin-top: 4px;
}
.money {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.overdue,
.failed {
  color: #b91c1c;
}
.due-info {
  padding: 0px 10px;
}
.saved {
  color: #15803d;
}
.saving {
  color: #475569;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.licences {
  text-align: left;
  font-variant-numeric: tabular-nums;
}
.row-link {
  display: block;
  border: 0;
  background: transparent;
  padding: 2px 4px;
  min-height: 24px;
  color: #1d4ed8;
  font-size: 11px;
  font-weight: 650;
}
.follow-up-button {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 32px;
  padding: 4px 7px;
  font-size: 12px;
  color: inherit;
  border: 1px solid transparent;
  background: transparent;
}
.follow-up-button:hover:not(:disabled) {
  border-color: #cbd5e1;
  background: #f8fafc;
}
.edit-mark {
  color: #64748b;
  font-size: 15px;
}
.status-cell {
  min-width: 110px;
}
.retry {
  display: block;
  padding: 2px 0;
  min-height: 24px;
  border: 0;
  background: transparent;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 600;
}
.spinner {
  width: 12px;
  height: 12px;
  border: 2px solid #cbd5e1;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
