import { getDealById, updateDealStage } from "./database";
import { publishDealUpdates } from "./liveSync";

import {
  PIPELINE_STAGES,
  TOTAL_DEALS,
  TOTAL_USERS,
} from "../constants/pipeline";

import type { Deal } from "../types/deal";

export interface TeammateSimulationConfig {
  enabled: boolean;
  intervalMs: number;
  currentUserId: string;
}

const DEFAULT_SIMULATION_CONFIG: TeammateSimulationConfig = {
  enabled: false,
  intervalMs: 5000,
  currentUserId: "user-1",
};

let simulationConfig: TeammateSimulationConfig = {
  ...DEFAULT_SIMULATION_CONFIG,
};

let timer: ReturnType<typeof setInterval> | null = null;

let isRunning = false;

function getRandomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function getRandomDealId(): string {
  const number = Math.floor(Math.random() * TOTAL_DEALS) + 1;

  return `deal-${String(number).padStart(5, "0")}`;
}

function getRandomTeammateId(): string {
  const teammateIds = Array.from(
    { length: TOTAL_USERS },
    (_, index) => `user-${index + 1}`,
  ).filter((id) => id !== simulationConfig.currentUserId);

  return getRandomItem(teammateIds);
}

export async function simulateTeammateUpdate(
  dealId?: string,
): Promise<Deal | null> {
  const targetId = dealId ?? getRandomDealId();

  const deal = await getDealById(targetId);

  if (!deal) return null;

  const availableStages = PIPELINE_STAGES.filter(
    (stage) => stage !== deal.stage,
  );

  const newStage = getRandomItem(availableStages);

  const result = await updateDealStage({
    dealId: deal.id,
    stage: newStage,
    expectedVersion: deal.version,
    updatedBy: getRandomTeammateId(),
  });

  if (result.status !== "SUCCESS") {
    return null;
  }

  publishDealUpdates([result.deal]);

  return result.deal;
}

async function runSimulationTick(): Promise<void> {
  if (!simulationConfig.enabled || isRunning) return;

  isRunning = true;

  try {
    await simulateTeammateUpdate();
  } catch (error) {
    console.error("Teammate simulation failed:", error);
  } finally {
    isRunning = false;
  }
}

export function startTeammateSimulation(): void {
  stopTeammateSimulation();

  simulationConfig.enabled = true;

  timer = setInterval(() => {
    void runSimulationTick();
  }, simulationConfig.intervalMs);
}

export function stopTeammateSimulation(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }

  simulationConfig.enabled = false;
}

export function getTeammateSimulationConfig(): TeammateSimulationConfig {
  return { ...simulationConfig };
}

export function setTeammateSimulationConfig(
  config: Partial<TeammateSimulationConfig>,
): void {
  const updatedConfig = {
    ...simulationConfig,
    ...config,
  };

  if (
    !Number.isSafeInteger(updatedConfig.intervalMs) ||
    updatedConfig.intervalMs < 500
  ) {
    throw new Error("Simulation interval must be at least 500 ms");
  }

  const validUserIds = Array.from(
    { length: TOTAL_USERS },
    (_, index) => `user-${index + 1}`,
  );

  if (!validUserIds.includes(updatedConfig.currentUserId)) {
    throw new Error("Invalid current user ID");
  }

  simulationConfig = updatedConfig;

  if (simulationConfig.enabled) {
    startTeammateSimulation();
  } else {
    stopTeammateSimulation();
  }
}
