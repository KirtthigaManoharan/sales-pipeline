<script lang="ts">
import { trapDialogFocus } from "../utils/dialogFocus";
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { usePipelineStore } from "../stores/pipelineStore";
import { useUserStore } from "../stores/userStore";
import { validateDealChange, isChangeSatisfied } from "../utils/dealRules";
import type { ConflictResolution, DealConflict } from "../types/pipeline";

export default defineComponent({
  props: { dealId: { type: String, required: true } },
  emits: ["close"],
  data() {
    return {
      reviewed: null as DealConflict | null,
      saving: false,
      message: "",
      opener: null as HTMLElement | null,
    };
  },
  computed: {
    ...mapStores(usePipelineStore, useUserStore),
    latest(): DealConflict | null {
      return this.pipelineStore.getDealConflict(this.dealId);
    },
    changed(): boolean {
      if (!this.latest || !this.reviewed) return true;
      return (
        this.latest.currentDeal.version !== this.reviewed.currentDeal.version ||
        this.latest.attemptedStage !== this.reviewed.attemptedStage ||
        this.latest.attemptedFollowUp !== this.reviewed.attemptedFollowUp ||
        this.latest.reopen !== this.reviewed.reopen ||
        this.latest.expectedVersion !== this.reviewed.expectedVersion ||
        this.latest.attemptedBy !== this.reviewed.attemptedBy
      );
    },
    unavailable(): boolean {
      return (
        this.saving ||
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.isLoading ||
        this.pipelineStore.isDealPending(this.dealId) ||
        !this.latest ||
        this.latest.attemptedBy !== this.userStore.currentUserId
      );
    },
    blockedReason(): string | null {
      if (!this.reviewed) return null;
      const change = {
        stage: this.reviewed.attemptedStage,
        nextFollowUpAt: this.reviewed.attemptedFollowUp,
        reopen: this.reviewed.reopen,
      };
      if (isChangeSatisfied(this.reviewed.currentDeal, change)) return null;
      return validateDealChange(this.reviewed.currentDeal, change);
    },
    teammate(): string {
      const id = this.reviewed?.currentDeal.updatedBy;
      return (
        this.userStore.users.find((user) => user.id === id)?.name ??
        id ??
        "Unknown"
      );
    },
  },
  mounted() {
    this.opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    this.reviewLatest();
    const dialog = this.$refs.dialog as HTMLDialogElement;
    dialog.showModal();
  },
  methods: {
    trapDialogFocus,
    reviewLatest() {
      const latest = this.latest;
      this.reviewed = latest
        ? { ...latest, currentDeal: { ...latest.currentDeal } }
        : null;
      this.message = "";
    },
    close() {
      if (this.saving) return;
      const dialog = this.$refs.dialog as HTMLDialogElement;
      if (dialog.open) dialog.close();
    },
    onCancel(event: Event) {
      if (this.saving) event.preventDefault();
    },
    onClose() {
      this.$emit("close");
      const opener = this.opener;
      this.$nextTick(() => {
        if (opener?.isConnected) opener.focus();
        else
          (
            document.getElementById("save-issues-heading") ??
            document.querySelector<HTMLElement>(".table-region")
          )?.focus();
      });
    },
    async resolve(resolution: ConflictResolution) {
      if (
        !this.reviewed ||
        this.unavailable ||
        this.changed ||
        (resolution === "APPLY_MY_CHANGE" && this.blockedReason)
      )
        return;
      this.saving = true;
      this.message = "";
      let shouldClose = false;
      try {
        const resolved = await this.pipelineStore.resolveDealConflict(
          this.dealId,
          resolution,
          this.reviewed.currentDeal.version,
        );
        if (resolved) shouldClose = true;
        else if (!this.latest) {
          // The retry may have failed for a non-conflict reason. The save
          // issues panel retains that failure; never claim it was saved.
          this.message =
            "The requested change was not saved. Close this dialog and check Save issues.";
        } else {
          this.message =
            "The change was not saved. Review the latest deal before trying again.";
        }
      } catch {
        this.message =
          "Could not resolve this conflict. Check Save issues and try again.";
      } finally {
        this.saving = false;
      }
      if (shouldClose) this.close();
    },
    formatFollowUp(value: string | null): string {
      return value
        ? new Date(value).toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
          })
        : "No follow-up";
    },
    formatDate(value: string): string {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? "Unknown time"
        : date.toLocaleString();
    },
  },
});
</script>

<template>
  <dialog
    @keydown="trapDialogFocus"
    ref="dialog"
    class="conflict-dialog"
    aria-labelledby="conflict-title"
    @cancel="onCancel"
    @close="onClose"
  >
    <div class="dialog-heading">
      <span class="warning-icon" aria-hidden="true">!</span>
      <div>
        <h2 id="conflict-title">Resolve save conflict</h2>
        <p>A newer saved change prevented your update.</p>
      </div>
    </div>
    <template v-if="reviewed">
      <div class="deal-identity">
        <strong>{{ reviewed.currentDeal.name }}</strong>
        <span>{{ reviewed.currentDeal.company }} · {{ dealId }}</span>
      </div>
      <div class="comparison">
        <div class="choice latest">
          <span class="label">Latest saved stage</span>
          <strong>{{ reviewed.currentDeal.stage }}</strong>
          <span class="detail"
            >Follow-up:
            {{ formatFollowUp(reviewed.currentDeal.nextFollowUpAt) }}</span
          >
          <span class="detail">Updated by {{ teammate }}</span>
          <span class="detail"
            >{{ formatDate(reviewed.currentDeal.updatedAt) }} · v{{
              reviewed.currentDeal.version
            }}</span
          >
        </div>
        <div class="choice attempted">
          <span class="label">Your requested change</span>
          <strong>{{ reviewed.attemptedStage ?? "Follow-up only" }}</strong>
          <span v-if="reviewed.attemptedFollowUp !== undefined" class="detail"
            >Follow-up: {{ formatFollowUp(reviewed.attemptedFollowUp) }}</span
          >
          <span v-if="reviewed.reopen" class="detail">Explicit reopen</span>
          <span class="detail">Not saved</span>
          <span class="detail">Based on v{{ reviewed.expectedVersion }}</span>
        </div>
      </div>
      <p class="explanation">
        Keep latest discards your unsaved request. Apply my change attempts a
        new save using the version shown above.
      </p>
    </template>
    <p v-if="latest && changed" class="warning" role="status">
      Another change arrived while you were reviewing.
      <button
        type="button"
        :disabled="saving"
        class="text-button"
        @click="reviewLatest"
      >
        Review latest version
      </button>
    </p>
    <p v-if="!latest" class="warning" role="status">
      This conflict is no longer available. Check Save issues for the current
      status.
    </p>
    <p
      v-else-if="latest.attemptedBy !== userStore.currentUserId"
      class="warning"
    >
      Switch back to the salesperson who attempted this update to resolve it.
    </p>
    <p v-if="blockedReason" class="warning" role="status">
      {{ blockedReason }} Keep latest to resolve this request.
    </p>
    <p v-if="message" role="alert" class="warning">{{ message }}</p>
    <p v-if="saving" role="status" class="explanation">Saving your decision…</p>
    <div class="footer">
      <button
        type="button"
        autofocus
        class="text-button"
        :disabled="saving"
        @click="close"
      >
        Decide later
      </button>
      <button
        type="button"
        class="secondary"
        :disabled="unavailable || changed"
        @click="resolve('KEEP_LATEST')"
      >
        Keep latest
      </button>
      <button
        type="button"
        class="primary"
        :disabled="unavailable || changed || !!blockedReason"
        @click="resolve('APPLY_MY_CHANGE')"
      >
        Apply my change
      </button>
    </div>
  </dialog>
</template>
<style scoped>
.conflict-dialog {
  width: min(570px, calc(100vw - 32px));
  max-height: 90vh;
  margin: auto;
  padding: 24px;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: #fff;
  color: #0f172a;
  box-shadow: 0 24px 80px #0f172a33;
}
.conflict-dialog::backdrop {
  background: #0f172a80;
}
.dialog-heading {
  display: flex;
  align-items: center;
  gap: 12px;
}
.warning-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #fef3c7;
  color: #92400e;
  font-size: 22px;
  font-weight: 700;
  flex-shrink: 0;
}
h2 {
  font-size: 20px;
  margin: 0;
}
.dialog-heading p {
  font-size: 13px;
  color: #64748b;
  margin: 4px 0 0;
}
.deal-identity {
  display: grid;
  gap: 4px;
  margin: 20px 0 12px;
}
.deal-identity span,
.detail {
  font-size: 12px;
  color: #64748b;
  overflow-wrap: anywhere;
}
.comparison {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.choice {
  display: grid;
  gap: 7px;
  border: 1px solid;
  padding: 14px;
  border-radius: 9px;
  min-width: 0;
}
.latest {
  border-color: #99f6e4;
  background: #f0fdfa;
}
.attempted {
  border-color: #bfdbfe;
  background: #eff6ff;
}
.label {
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.choice strong {
  font-size: 17px;
}
.explanation,
.warning {
  font-size: 13px;
  line-height: 1.5;
  margin: 14px 0;
}
.explanation {
  color: #475569;
}
.warning {
  background: #fff7ed;
  color: #9a3412;
  border-radius: 7px;
  padding: 10px;
}
.footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
button {
  font: inherit;
  font-size: 12px;
  font-weight: 650;
  padding: 8px 12px;
  border-radius: 7px;
  min-height: 36px;
}
.text-button {
  color: #1d4ed8;
  background: transparent;
  border: 0;
}
.secondary {
  color: #334155;
  background: #fff;
  border: 1px solid #cbd5e1;
}
.primary {
  color: #fff;
  background: #2563eb;
  border: 1px solid #2563eb;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
button:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}
@media (max-width: 480px) {
  .comparison {
    grid-template-columns: 1fr;
  }
  .conflict-dialog {
    padding: 18px;
  }
}
</style>
