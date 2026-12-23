<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";

import { useUserStore } from "../stores/userStore";
import { usePipelineStore } from "../stores/pipelineStore";
import { useSimulationStore } from "../stores/simulationStore";
import UserSelect from "./UserSelect.vue";

export default defineComponent({
  name: "PipelineHeader",

  emits: ["open-settings"],

  components: {
    UserSelect,
  },

  computed: {
    ...mapStores(useUserStore, usePipelineStore, useSimulationStore),

    isUserSwitchDisabled(): boolean {
      return (
        this.pipelineStore.isLoading ||
        this.pipelineStore.hasPendingUpdates ||
        this.pipelineStore.isBulkUpdating ||
        this.simulationStore.isSimulatingUpdate
      );
    },
  },

  methods: {
    handleUserChange(userId: string): void {
      if (
        this.isUserSwitchDisabled ||
        userId === this.userStore.currentUserId
      ) {
        return;
      }

      this.userStore.switchUser(userId);
      this.simulationStore.syncConfiguration();

      this.pipelineStore.cancelPendingSearch();
      this.pipelineStore.clearSelection();

      this.pipelineStore.setFilters({
        searchQuery: this.pipelineStore.searchInput,
      });
    },
  },
});
</script>

<template>
  <header class="pipeline-header">
    <div class="header-brand">
      <div class="brand-icon" aria-hidden="true">
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M4 19V5" />
          <path d="M4 19h16" />
          <path d="M9 15v-4" />
          <path d="M14 15V7" />
          <path d="M19 15V4" />
        </svg>
      </div>

      <div>
        <h1>Sales Pipeline</h1>
        <p>Manage deals and collaborate with your team</p>
      </div>
    </div>

    <div class="header-actions">
      <div
        class="live-indicator"
        :class="{ inactive: !pipelineStore.isLiveSyncActive }"
        role="status"
        :title="
          pipelineStore.isLiveSyncActive
            ? 'Live update subscription is active'
            : 'Live update subscription is inactive'
        "
      >
        <span class="status-dot"></span>

        {{ pipelineStore.isLiveSyncActive ? "Live" : "Offline" }}
      </div>

      <button
        class="settings-button"
        type="button"
        aria-label="Open simulation settings"
        title="Simulation settings"
        @click="$emit('open-settings')"
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
          <circle cx="8" cy="7" r="2" fill="white" />
          <circle cx="16" cy="12" r="2" fill="white" />
          <circle cx="10" cy="17" r="2" fill="white" />
        </svg>
      </button>

      <span class="header-divider" aria-hidden="true"></span>

      <div class="user-switcher">
        <span class="user-avatar" aria-hidden="true">
          {{
            userStore.currentUser?.name
              .split(" ")
              .map((part) => part[0])
              .slice(0, 2)
              .join("") ?? "?"
          }}
        </span>

        <UserSelect
          :users="userStore.users"
          :current-user-id="userStore.currentUserId"
          :disabled="isUserSwitchDisabled"
          @change="handleUserChange"
        />
      </div>
    </div>
  </header>
</template>

<style scoped>
.pipeline-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 20px;
  padding: 18px 24px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.header-brand,
.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  background: var(--color-primary);
  color: white;
  border-radius: 10px;
}

.header-brand h1 {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.6px;
  color: #0f172a;
}

.header-brand p {
  margin-top: 4px;
  color: var(--color-muted);
  font-size: 13px;
}

.live-indicator {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 11px;
  border-radius: 20px;
  background: #f0fdf4;
  color: #15803d;
  font-size: 12px;
  font-weight: 600;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.live-indicator.inactive {
  background: #f1f5f9;
  color: #64748b;
}

.settings-button {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
}

.header-divider {
  height: 30px;
  width: 1px;
  background: var(--color-border);
}

.user-switcher {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}

.user-avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #e0e7ff;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
}

.user-switcher select {
  max-width: 180px;
  min-height: 30px;
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--color-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 600px) {
  .pipeline-header {
    padding: 16px;
    gap: 16px;
  }

  .header-actions {
    flex-wrap: wrap;
  }

  .header-brand h1 {
    font-size: 20px;
  }
}
</style>
