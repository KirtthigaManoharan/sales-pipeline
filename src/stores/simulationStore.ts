import { defineStore } from "pinia";

import {
  getNetworkConfig,
  setNetworkConfig,
  resetNetworkConfig,
  setFailNextSave,
} from "../services/networkSimulator";

import type { NetworkConfig } from "../services/networkSimulator";

import {
  getTeammateSimulationConfig,
  setTeammateSimulationConfig,
  simulateTeammateUpdate,
} from "../services/teammateSimulator";

import type { TeammateSimulationConfig } from "../services/teammateSimulator";

import { useUserStore } from "./userStore";
import { TOTAL_USERS } from "../constants/pipeline";
import type { Deal } from "../types/deal";

interface SimulationState {
  networkConfig: NetworkConfig;
  teammateConfig: TeammateSimulationConfig;
  isSimulatingUpdate: boolean;
  error: string | null;
  lastSimulatedDeal: Deal | null;
}

export const useSimulationStore = defineStore("simulation", {
  state: (): SimulationState => ({
    networkConfig: getNetworkConfig(),
    teammateConfig: getTeammateSimulationConfig(),
    isSimulatingUpdate: false,
    error: null,
    lastSimulatedDeal: null,
  }),

  getters: {
    isTeammateSimulationEnabled(state): boolean {
      return state.teammateConfig.enabled;
    },

    simulatedTeammateCount(): number {
      return TOTAL_USERS - 1;
    },

    averageNetworkLatency(state): number {
      return (state.networkConfig.minDelay + state.networkConfig.maxDelay) / 2;
    },

    networkSuccessRate(state): number {
      return 100 - state.networkConfig.failureRate;
    },
  },

  actions: {
    initializeSimulation(): void {
      const userStore = useUserStore();

      setTeammateSimulationConfig({
        currentUserId: userStore.currentUserId,
      });

      this.syncConfiguration();
    },

    syncConfiguration(): void {
      this.networkConfig = getNetworkConfig();
      this.teammateConfig = getTeammateSimulationConfig();
    },

    updateNetworkConfig(config: Partial<NetworkConfig>): boolean {
      this.error = null;

      try {
        setNetworkConfig(config);

        this.networkConfig = getNetworkConfig();

        return true;
      } catch (error) {
        this.error =
          error instanceof Error
            ? error.message
            : "Invalid network configuration";

        return false;
      }
    },

    setLatencyRange(minDelay: number, maxDelay: number): boolean {
      return this.updateNetworkConfig({
        minDelay,
        maxDelay,
      });
    },

    setFailureRate(failureRate: number): boolean {
      return this.updateNetworkConfig({
        failureRate,
      });
    },

    forceNextSaveFailure(): void {
      setFailNextSave(true);
    },

    cancelForcedSaveFailure(): void {
      setFailNextSave(false);
    },

    updateTeammateConfig(config: Partial<TeammateSimulationConfig>): boolean {
      this.error = null;

      try {
        const userStore = useUserStore();

        setTeammateSimulationConfig({
          ...config,
          currentUserId: userStore.currentUserId,
        });

        this.teammateConfig = getTeammateSimulationConfig();

        return true;
      } catch (error) {
        this.error =
          error instanceof Error
            ? error.message
            : "Invalid teammate configuration";

        return false;
      }
    },

    toggleTeammateSimulation(enabled: boolean): boolean {
      return this.updateTeammateConfig({
        enabled,
      });
    },

    setTeammateInterval(intervalMs: number): boolean {
      return this.updateTeammateConfig({
        intervalMs,
      });
    },

    async triggerTeammateUpdate(dealId?: string): Promise<Deal | null> {
      if (this.isSimulatingUpdate) return null;

      this.isSimulatingUpdate = true;
      this.error = null;
      this.lastSimulatedDeal = null;

      try {
        const updatedDeal = await simulateTeammateUpdate(dealId);

        if (!updatedDeal) {
          this.error = "Teammate update could not be completed";

          return null;
        }

        this.lastSimulatedDeal = updatedDeal;

        return updatedDeal;
      } catch (error) {
        this.error =
          error instanceof Error
            ? error.message
            : "Failed to simulate teammate update";

        return null;
      } finally {
        this.isSimulatingUpdate = false;
      }
    },

    resetSimulation(): void {
      const userStore = useUserStore();

      resetNetworkConfig();

      setTeammateSimulationConfig({
        enabled: false,
        intervalMs: 5000,
        currentUserId: userStore.currentUserId,
      });

      this.syncConfiguration();

      this.error = null;
      this.lastSimulatedDeal = null;
    },

    dismissError(): void {
      this.error = null;
    },

    stopSimulation(): void {
      this.updateTeammateConfig({
        enabled: false,
      });

      setFailNextSave(false);
    },
  },
});
