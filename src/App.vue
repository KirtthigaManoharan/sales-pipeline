<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";
import { initializeDatabase } from "./services/database";
import { useUserStore } from "./stores/userStore";
import { usePipelineStore } from "./stores/pipelineStore";
import { useSimulationStore } from "./stores/simulationStore";
import PipelineHeader from "./components/PipelineHeader.vue";
import PipelineSummary from "./components/PipelineSummary.vue";
import DealFilters from "./components/DealFilters.vue";
import DealsTable from "./components/DealsTable.vue";
import Pagination from "./components/Pagination.vue";
import BulkActionBar from "./components/BulkActionBar.vue";
import LiveUpdatesBanner from "./components/LiveUpdatesBanner.vue";
import ConflictDialog from "./components/ConflictDialog.vue";
import SaveNotifications from "./components/SaveNotifications.vue";
import SimulationSettings from "./components/SimulationSettings.vue";
import PipelineLoader from "./components/PipelineLoader.vue";

export default defineComponent({
  name: "App",
  components: {
    PipelineHeader,
    PipelineSummary,
    DealFilters,
    DealsTable,
    Pagination,
    BulkActionBar,
    LiveUpdatesBanner,
    ConflictDialog,
    SaveNotifications,
    SimulationSettings,
    PipelineLoader,
  },

  data() {
    return {
      isInitializing: true,
      initializationError: null as string | null,
      loadingMessage: "Preparing sales pipeline...",
      isDisposed: false,
      showSettings: false,
      activeConflictId: null as string | null,
    };
  },

  computed: {
    ...mapStores(useUserStore, usePipelineStore, useSimulationStore),
  },

  mounted() {
    void this.initializeApplication();
  },

  beforeUnmount() {
    this.isDisposed = true;

    this.pipelineStore.cancelPendingSearch();
    this.pipelineStore.stopLiveSync();
    this.simulationStore.stopSimulation();
  },

  methods: {
    async initializeApplication(): Promise<void> {
      this.isInitializing = true;
      this.initializationError = null;

      try {
        this.loadingMessage = "Preparing local database...";

        await initializeDatabase();

        if (this.isDisposed) return;

        this.pipelineStore.startLiveSync();

        this.loadingMessage = "Loading deals and salespeople...";

        await Promise.all([
          this.userStore.loadUsers(),
          this.pipelineStore.loadDeals(),
        ]);

        if (this.isDisposed) return;

        if (this.userStore.error) {
          throw new Error(this.userStore.error);
        }

        if (this.pipelineStore.error) {
          throw new Error(this.pipelineStore.error);
        }

        this.simulationStore.initializeSimulation();
      } catch (error) {
        if (this.isDisposed) return;

        this.initializationError =
          error instanceof Error
            ? error.message
            : "Failed to initialize application";
      } finally {
        if (!this.isDisposed) {
          this.isInitializing = false;
        }
      }
    },
  },
});
</script>

<template>
  <div class="app-shell">
    <header v-if="isInitializing || initializationError" class="loading-header">
      <h1>Sales Pipeline</h1>
      <p>Manage deals and collaborate with your team</p>
    </header>

    <PipelineHeader v-else @open-settings="showSettings = true" />

    <main class="dashboard">
      <PipelineLoader v-if="isInitializing" :message="loadingMessage" />

      <section
        v-else-if="initializationError"
        class="initialization-state surface"
      >
        <h2>Unable to load sales pipeline</h2>

        <p class="error-message" role="alert">
          {{ initializationError }}
        </p>

        <button class="primary-button" @click="initializeApplication">
          Try again
        </button>
      </section>

      <template v-else>
        <PipelineSummary />

        <section v-if="showSettings" class="settings-placeholder surface">
          <SimulationSettings
            v-if="showSettings"
            @close="showSettings = false"
          />

          <button @click="showSettings = false">Close</button>
        </section>

        <section class="workspace surface">
          <div class="workspace-heading">
            <div>
              <h2>Deals</h2>

              <p>View and manage your sales opportunities</p>
            </div>

            <span class="deal-count" role="status">
              {{ pipelineStore.filteredCount.toLocaleString() }}
              deals
            </span>
          </div>

          <DealFilters />

          <LiveUpdatesBanner />

          <BulkActionBar />

          <SaveNotifications @review-conflict="activeConflictId = $event" />

          <nav aria-label="Keyboard navigation">
            <a href="#deals-table-region" class="skip-link">
              Skip to deals table
            </a>

            <a href="#pipeline-pagination" class="skip-link">
              Skip to pagination
            </a>
          </nav>

          <DealsTable />

          <div id="pipeline-pagination" tabindex="-1">
            <Pagination />
          </div>

          <ConflictDialog
            v-if="activeConflictId"
            :deal-id="activeConflictId"
            @close="activeConflictId = null"
          />
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.dashboard {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
}

.loading-header {
  padding: 20px 24px;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.loading-header h1 {
  font-size: 22px;
}

.loading-header p {
  margin-top: 5px;
  color: var(--color-muted);
  font-size: 13px;
}

.workspace {
  min-width: 0;
}

.workspace-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px;
  border-bottom: 1px solid var(--color-border);
}

.workspace-heading h2 {
  font-size: 18px;
  color: #0f172a;
}

.workspace-heading p {
  margin-top: 5px;
  font-size: 13px;
  color: var(--color-muted);
}

.deal-count {
  font-size: 12px;
  font-weight: 600;
  padding: 7px 12px;
  border-radius: 6px;
  background: #eff6ff;
  color: #1d4ed8;
  white-space: nowrap;
}

.workspace-placeholder {
  display: grid;
  place-items: center;
  min-height: 240px;
  padding: 20px;
  font-size: 14px;
  color: var(--color-muted);
}

.settings-placeholder {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  font-size: 14px;
}

.initialization-state {
  min-height: 280px;
  padding: 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 16px;
}

.initialization-state h2 {
  font-size: 18px;
}

.initialization-state p {
  font-size: 14px;
  color: var(--color-muted);
}

.initialization-state .error-message {
  color: var(--color-danger);
}

.spinner {
  width: 36px;
  height: 36px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 600px) {
  .dashboard {
    padding: 16px;
    gap: 16px;
  }
}
</style>
