<script lang="ts">
import { trapDialogFocus } from "../utils/dialogFocus";
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { useSimulationStore } from "../stores/simulationStore";
import { usePipelineStore } from "../stores/pipelineStore";

export default defineComponent({
  emits: ["close"],
  data() {
    return {
      minDelay: 300 as number | string,
      maxDelay: 1500 as number | string,
      failureRate: 10 as number | string,
      intervalMs: 5000 as number | string,
      targetDealId: "",
      networkError: "",
      teammateError: "",
      networkNotice: "",
      teammateNotice: "",
      isTriggering: false,
      opener: null as HTMLElement | null,
    };
  },
  computed: {
    ...mapStores(useSimulationStore, usePipelineStore),
    saveInProgress(): boolean {
      return (
        this.pipelineStore.hasPendingUpdates ||
        this.pipelineStore.isBulkUpdating ||
        this.pipelineStore.isLoading
      );
    },
    networkDirty(): boolean {
      const config = this.simulationStore.networkConfig;
      return (
        this.minDelay !== config.minDelay ||
        this.maxDelay !== config.maxDelay ||
        this.failureRate !== config.failureRate
      );
    },
    intervalDirty(): boolean {
      return this.intervalMs !== this.simulationStore.teammateConfig.intervalMs;
    },
  },
  mounted() {
    this.opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    this.simulationStore.syncConfiguration();
    this.readConfig();
    const dialog = this.$refs.settingsDialog as HTMLDialogElement;
    dialog.showModal();
  },
  methods: {
    trapDialogFocus,
    readConfig() {
      const { minDelay, maxDelay, failureRate } =
        this.simulationStore.networkConfig;
      this.minDelay = minDelay;
      this.maxDelay = maxDelay;
      this.failureRate = failureRate;
      this.intervalMs = this.simulationStore.teammateConfig.intervalMs;
    },
    close() {
      const dialog = this.$refs.settingsDialog as HTMLDialogElement;
      if (dialog.open) dialog.close();
    },
    onClose() {
      this.$emit("close");
      const opener = this.opener;
      this.$nextTick(() => {
        if (opener?.isConnected) opener.focus();
      });
    },
    applyNetwork() {
      this.networkError = "";
      this.networkNotice = "";
      const { minDelay, maxDelay, failureRate } = this;
      if (
        typeof minDelay !== "number" ||
        typeof maxDelay !== "number" ||
        !Number.isInteger(minDelay) ||
        !Number.isInteger(maxDelay) ||
        minDelay < 0 ||
        maxDelay < minDelay ||
        maxDelay > 30000
      ) {
        this.networkError =
          "Enter a valid latency range from 0 to 30,000 ms. Maximum must be at least minimum.";
        return;
      }
      if (
        typeof failureRate !== "number" ||
        !Number.isFinite(failureRate) ||
        failureRate < 0 ||
        failureRate > 100
      ) {
        this.networkError = "Enter a failure rate between 0 and 100%.";
        return;
      }
      try {
        this.simulationStore.updateNetworkConfig({
          minDelay,
          maxDelay,
          failureRate,
        });
        const config = this.simulationStore.networkConfig;
        if (
          config.minDelay !== minDelay ||
          config.maxDelay !== maxDelay ||
          config.failureRate !== failureRate
        ) {
          this.networkError =
            this.simulationStore.error || "Network settings were not applied.";
          return;
        }
        this.networkNotice = "Network settings applied. No page reload needed.";
      } catch (error) {
        this.networkError =
          error instanceof Error
            ? error.message
            : "Could not apply network settings.";
      }
    },
    setPreset(minDelay: number, maxDelay: number, failureRate: number) {
      this.minDelay = minDelay;
      this.maxDelay = maxDelay;
      this.failureRate = failureRate;
      this.applyNetwork();
    },
    forceFailure() {
      if (this.saveInProgress) return;
      this.networkError = "";
      try {
        this.simulationStore.forceNextSaveFailure();
        this.networkNotice =
          "One-shot failure requested. The next save attempt will fail, then the regular failure rate resumes.";
      } catch (error) {
        this.networkError =
          error instanceof Error
            ? error.message
            : "Could not force the next failure.";
      }
    },
    cancelFailure() {
      this.networkError = "";
      try {
        this.simulationStore.cancelForcedSaveFailure();
        this.networkNotice =
          "One-shot failure canceled. The regular failure rate still applies.";
      } catch (error) {
        this.networkError =
          error instanceof Error
            ? error.message
            : "Could not cancel the next failure.";
      }
    },
    toggleTeammates(event: Event) {
      const input = event.target as HTMLInputElement;
      const enabled = input.checked;
      this.teammateError = "";
      this.teammateNotice = "";
      try {
        this.simulationStore.toggleTeammateSimulation(enabled);
        if (this.simulationStore.teammateConfig.enabled !== enabled) {
          this.teammateError =
            this.simulationStore.error || "Could not change teammate activity.";
        } else {
          this.teammateNotice = enabled
            ? "Automatic teammate activity enabled."
            : "Automatic teammate activity stopped.";
        }
      } catch (error) {
        this.teammateError =
          error instanceof Error
            ? error.message
            : "Could not change teammate activity.";
      } finally {
        input.checked = this.simulationStore.teammateConfig.enabled;
      }
    },
    applyInterval() {
      this.teammateError = "";
      this.teammateNotice = "";
      const interval = this.intervalMs;
      if (
        typeof interval !== "number" ||
        !Number.isInteger(interval) ||
        interval < 1000 ||
        interval > 60000
      ) {
        this.teammateError = "Enter an interval between 1,000 and 60,000 ms.";
        return;
      }
      try {
        this.simulationStore.setTeammateInterval(interval);
        if (this.simulationStore.teammateConfig.intervalMs !== interval) {
          this.teammateError =
            this.simulationStore.error || "Interval was not applied.";
          return;
        }
        this.teammateNotice = "Teammate update interval applied.";
      } catch (error) {
        this.teammateError =
          error instanceof Error ? error.message : "Could not apply interval.";
      }
    },
    useSelectedDeal() {
      const ids = this.pipelineStore.getSelectedDealIds();
      if (ids.length === 1 && ids[0]) {
        this.targetDealId = ids[0];
        this.teammateError = "";
      }
    },
    async simulateUpdate() {
      if (this.isTriggering || this.simulationStore.isSimulatingUpdate) return;
      this.teammateError = "";
      this.teammateNotice = "";
      const dealId = this.targetDealId.trim();
      if (dealId && !this.pipelineStore.getDeal(dealId)) {
        this.teammateError =
          "Deal ID not found. Copy an exact deal ID from the table.";
        return;
      }
      this.isTriggering = true;
      try {
        const deal = await this.simulationStore.triggerTeammateUpdate(
          dealId || undefined,
        );
        if (deal) {
          this.teammateNotice =
            dealId && deal.id !== dealId
              ? "A different deal was updated: " +
                deal.id +
                ". Check the targeted update implementation."
              : deal.id +
                " moved to " +
                deal.stage +
                " (version " +
                deal.version +
                ").";
        } else {
          this.teammateError =
            this.simulationStore.error ||
            "No teammate update was saved. Try again.";
        }
      } catch (error) {
        this.teammateError =
          error instanceof Error
            ? error.message
            : "Could not simulate teammate update.";
      } finally {
        this.isTriggering = false;
      }
    },
    resetSettings() {
      if (
        this.saveInProgress ||
        this.isTriggering ||
        this.simulationStore.isSimulatingUpdate
      )
        return;
      this.networkError = "";
      this.teammateError = "";
      this.networkNotice = "";
      this.teammateNotice = "";
      try {
        this.simulationStore.resetSimulation();
        this.simulationStore.syncConfiguration();
        this.readConfig();
        this.targetDealId = "";
        this.networkNotice =
          "Simulation settings reset. Existing deals are unchanged.";
      } catch (error) {
        this.networkError =
          error instanceof Error ? error.message : "Could not reset settings.";
      }
    },
  },
});
</script>

<template>
  <dialog
    @keydown="trapDialogFocus"
    ref="settingsDialog"
    class="settings-dialog"
    aria-labelledby="simulation-settings-title"
    @close="onClose"
  >
    <header class="settings-header">
      <div>
        <h2 id="simulation-settings-title">Simulation settings</h2>
        <p>Reproduce slow saves, failures and concurrent changes.</p>
      </div>
      <button
        type="button"
        class="close-button"
        aria-label="Close simulation settings"
        autofocus
        @click="close"
      >
        ×
      </button>
    </header>

    <div class="settings-body">
      <section class="settings-section" aria-labelledby="network-title">
        <div class="section-heading">
          <div>
            <h3 id="network-title">Network conditions</h3>
            <p>Changes apply to the fake API in this browser tab.</p>
          </div>
          <span class="live-label"
            >Active: {{ simulationStore.networkConfig.failureRate }}%
            failure</span
          >
        </div>

        <div class="presets" aria-label="Network presets">
          <button
            type="button"
            class="preset"
            @click="setPreset(300, 1500, 10)"
          >
            <strong>Default</strong><span>300–1,500 ms · 10%</span>
          </button>
          <button type="button" class="preset" @click="setPreset(300, 300, 0)">
            <strong>Reliable</strong><span>300 ms · 0%</span>
          </button>
          <button
            type="button"
            class="preset"
            @click="setPreset(1500, 3000, 10)"
          >
            <strong>Slow</strong><span>1,500–3,000 ms · 10%</span>
          </button>
          <button
            type="button"
            class="preset"
            @click="setPreset(300, 1500, 100)"
          >
            <strong>All saves fail</strong><span>300–1,500 ms · 100%</span>
          </button>
        </div>

        <form class="network-form" novalidate @submit.prevent="applyNetwork">
          <div class="field-grid">
            <label
              >Minimum latency (ms)
              <input
                v-model.number="minDelay"
                type="number"
                min="0"
                max="30000"
                step="1"
                required
              />
            </label>
            <label
              >Maximum latency (ms)
              <input
                v-model.number="maxDelay"
                type="number"
                min="0"
                max="30000"
                step="1"
                required
              />
            </label>
          </div>
          <label for="failure-rate" class="range-label"
            >Save failure rate
            <output>{{ failureRate === "" ? "—" : failureRate }}%</output>
          </label>
          <div class="rate-row">
            <input
              id="failure-rate"
              v-model.number="failureRate"
              type="range"
              min="0"
              max="100"
              step="1"
            />
            <input
              v-model.number="failureRate"
              type="number"
              min="0"
              max="100"
              step="1"
              aria-label="Save failure rate percentage"
              required
            />
          </div>
          <div class="range-ticks">
            <span>0% · Reliable</span><span>100% · Every save fails</span>
          </div>
          <div class="form-actions">
            <span class="muted"
              >Active latency: {{ simulationStore.networkConfig.minDelay }}–{{
                simulationStore.networkConfig.maxDelay
              }}
              ms</span
            >
            <button
              type="submit"
              class="primary-button"
              :disabled="!networkDirty"
            >
              Apply network settings
            </button>
          </div>
        </form>

        <div class="one-shot">
          <div>
            <strong>Force next save to fail</strong>
            <p>
              One save attempt fails regardless of the configured failure rate.
            </p>
          </div>
          <div class="button-group">
            <button
              type="button"
              class="secondary-button"
              :disabled="saveInProgress"
              @click="forceFailure"
            >
              Fail next save
            </button>
            <button type="button" class="text-button" @click="cancelFailure">
              Cancel forced failure
            </button>
          </div>
          <p v-if="saveInProgress" class="muted">
            Wait for active saves to finish before requesting a one-shot
            failure.
          </p>
        </div>
        <p v-if="networkError" class="feedback error" role="alert">
          {{ networkError }}
        </p>
        <p
          v-if="networkNotice && !networkError"
          class="feedback success"
          role="status"
        >
          {{ networkNotice }}
        </p>
      </section>

      <section class="settings-section" aria-labelledby="teammate-title">
        <div class="section-heading">
          <div>
            <h3 id="teammate-title">Teammate activity</h3>
            <p>Simulate changes made by other salespeople.</p>
          </div>
          <span
            class="live-label"
            :class="{ paused: !simulationStore.teammateConfig.enabled }"
          >
            {{ simulationStore.teammateConfig.enabled ? "Running" : "Paused" }}
          </span>
        </div>

        <label class="switch-row">
          <span
            ><strong>Automatic teammate updates</strong
            ><span class="muted"
              >Generate background changes without another tab.</span
            ></span
          >
          <input
            type="checkbox"
            class="switch"
            :checked="simulationStore.teammateConfig.enabled"
            @change="toggleTeammates"
          />
        </label>

        <form class="interval-form" novalidate @submit.prevent="applyInterval">
          <label
            >Update interval (ms)
            <input
              v-model.number="intervalMs"
              type="number"
              min="1000"
              max="60000"
              step="1000"
              required
            />
          </label>
          <button
            type="submit"
            class="secondary-button"
            :disabled="!intervalDirty"
          >
            Apply interval
          </button>
        </form>
        <p class="muted">
          Active interval:
          {{ simulationStore.teammateConfig.intervalMs / 1000 }} seconds.
        </p>

        <div class="targeted">
          <strong>Simulate a teammate update now</strong>
          <p>
            Enter a deal ID to target a specific record, or leave it blank to
            update a random deal.
          </p>
          <form class="target-form" @submit.prevent="simulateUpdate">
            <label class="target-label"
              >Deal ID (optional)
              <input
                v-model="targetDealId"
                type="text"
                placeholder="e.g. deal-00001"
                autocomplete="off"
              />
            </label>
            <button
              v-if="pipelineStore.selectedCount === 1"
              type="button"
              class="secondary-button"
              @click="useSelectedDeal"
            >
              Use selected deal
            </button>
            <button
              type="submit"
              class="primary-button"
              :disabled="
                isTriggering ||
                simulationStore.isSimulatingUpdate ||
                pipelineStore.isLoading
              "
            >
              {{ isTriggering ? "Updating…" : "Simulate update" }}
            </button>
          </form>
        </div>
        <p v-if="teammateError" class="feedback error" role="alert">
          {{ teammateError }}
        </p>
        <p
          v-if="teammateNotice && !teammateError"
          class="feedback success"
          role="status"
        >
          {{ teammateNotice }}
        </p>
      </section>
      <p class="scope-note">
        Simulation settings are local to this tab. Saved deals and live updates
        are shared between tabs of the same browser profile.
      </p>
    </div>

    <footer class="settings-footer">
      <button
        type="button"
        class="secondary-button"
        :disabled="
          saveInProgress || isTriggering || simulationStore.isSimulatingUpdate
        "
        @click="resetSettings"
      >
        Reset simulation settings
      </button>
      <button type="button" class="primary-button" @click="close">Done</button>
    </footer>
  </dialog>
</template>

<style scoped>
.settings-dialog {
  margin: auto;
  padding: 0;
  width: min(650px, calc(100vw - 32px));
  max-height: calc(100dvh - 40px);
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  box-shadow: 0 24px 80px #0f172a40;
  color: #0f172a;
  background: #fff;
  overflow: hidden;
}
.settings-dialog[open] {
  display: flex;
  flex-direction: column;
}
.settings-dialog::backdrop {
  background: #0f172a80;
}
.settings-header,
.settings-footer {
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 16px 22px;
}
.settings-header {
  border-bottom: 1px solid #e2e8f0;
}
.settings-footer {
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
}
.settings-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.settings-header p,
.section-heading p,
.one-shot p,
.targeted p {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: #64748b;
}
.settings-body {
  overflow-y: auto;
  padding: 20px 22px;
  display: grid;
  gap: 24px;
  min-height: 0;
}
.settings-section {
  display: grid;
  gap: 14px;
  min-width: 0;
}
.settings-section + .settings-section {
  border-top: 1px solid #e2e8f0;
  padding-top: 20px;
}
.section-heading {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}
.section-heading h3 {
  font-size: 15px;
  margin: 0;
  font-weight: 700;
}
.live-label {
  color: #166534;
  font-size: 11px;
  font-weight: 650;
  padding: 5px 9px;
  border-radius: 6px;
  background: #dcfce7;
  white-space: nowrap;
}
.live-label.paused {
  background: #f1f5f9;
  color: #475569;
}
.presets {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
button,
input {
  font: inherit;
}
button {
  min-height: 35px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.preset {
  display: grid;
  gap: 5px;
  text-align: left;
  padding: 9px;
  background: #fff;
  border: 1px solid #e2e8f0;
  color: #334155;
}
.preset span {
  font-size: 10px;
  font-weight: 500;
  color: #64748b;
}
.preset:hover {
  border-color: #93c5fd;
  background: #eff6ff;
}
label {
  display: grid;
  gap: 6px;
  color: #334155;
  font-size: 12px;
  font-weight: 650;
}
input:not([type="range"]):not([type="checkbox"]) {
  width: 100%;
  min-width: 0;
  min-height: 36px;
  padding: 7px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  color: #0f172a;
  background: #fff;
  font-size: 13px;
  box-sizing: border-box;
}
.network-form {
  display: grid;
  gap: 10px;
}
.field-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.range-label {
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
}
.range-label output {
  font-weight: 700;
  color: #2563eb;
  font-variant-numeric: tabular-nums;
}
.rate-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 78px;
  gap: 12px;
  align-items: center;
}
input[type="range"] {
  width: 100%;
  accent-color: #2563eb;
  cursor: pointer;
}
.range-ticks {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #64748b;
  font-size: 11px;
  margin-top: -6px;
}
.form-actions,
.button-group {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 9px;
}
.muted {
  font-size: 11px;
  line-height: 1.5;
  font-weight: 400;
  color: #64748b;
  margin: 0;
}
.primary-button,
.secondary-button,
.text-button {
  padding: 8px 12px;
}
.primary-button {
  color: #fff;
  background: #2563eb;
  border: 1px solid #2563eb;
}
.secondary-button {
  color: #334155;
  background: #fff;
  border: 1px solid #cbd5e1;
}
.text-button,
.close-button {
  color: #475569;
  border: 0;
  background: transparent;
}
.close-button {
  font-size: 24px;
  width: 36px;
  line-height: 1;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.one-shot,
.targeted {
  display: grid;
  gap: 9px;
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 9px;
  background: #f8fafc;
}
.one-shot strong,
.targeted strong,
.switch-row strong {
  font-size: 13px;
  color: #0f172a;
}
.one-shot .button-group {
  justify-content: flex-start;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
}
.switch-row span span {
  display: block;
  margin-top: 4px;
}
.switch-row input {
  width: 18px;
  height: 18px;
  min-height: 0;
  accent-color: #2563eb;
  flex-shrink: 0;
  cursor: pointer;
}
.interval-form,
.target-form {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}
.interval-form label,
.target-label {
  flex: 1;
  min-width: 155px;
}
.feedback {
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.feedback.error {
  background: #fef2f2;
  color: #b91c1c;
}
.feedback.success {
  background: #f0fdf4;
  color: #166534;
}
.scope-note {
  color: #64748b;
  font-size: 11px;
  margin: 0;
  line-height: 1.5;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}
@media (max-width: 480px) {
  .presets {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settings-header,
  .settings-footer,
  .settings-body {
    padding: 14px;
  }
  .field-grid {
    grid-template-columns: 1fr;
  }
}
</style>
