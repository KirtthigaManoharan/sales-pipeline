import { DEFAULT_NETWORK_CONFIG } from "../constants/pipeline";

export interface NetworkConfig {
  minDelay: number;
  maxDelay: number;
  failureRate: number;
}

let networkConfig: NetworkConfig = {
  ...DEFAULT_NETWORK_CONFIG,
};

let failNextSave = false;

export function getRandomLatency(): number {
  const { minDelay, maxDelay } = networkConfig;

  return Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay;
}

export async function simulateLatency(): Promise<void> {
  const delay = getRandomLatency();

  await new Promise<void>((resolve) => {
    setTimeout(resolve, delay);
  });
}

export function shouldFail(): boolean {
  return Math.random() * 100 < networkConfig.failureRate;
}

export function setFailNextSave(value: boolean): void {
  failNextSave = value;
}

export function shouldSaveFail(): boolean {
  if (failNextSave) {
    failNextSave = false;
    return true;
  }

  return shouldFail();
}

export function getNetworkConfig(): NetworkConfig {
  return { ...networkConfig };
}

export function setNetworkConfig(config: Partial<NetworkConfig>): void {
  const updatedConfig = {
    ...networkConfig,
    ...config,
  };

  const { minDelay, maxDelay, failureRate } = updatedConfig;

  if (
    !Number.isInteger(minDelay) ||
    !Number.isInteger(maxDelay) ||
    minDelay < 0 ||
    maxDelay < minDelay
  ) {
    throw new Error("Invalid latency range");
  }

  if (!Number.isFinite(failureRate) || failureRate < 0 || failureRate > 100) {
    throw new Error("Invalid failure rate");
  }

  networkConfig = updatedConfig;
}

export function resetNetworkConfig(): void {
  networkConfig = { ...DEFAULT_NETWORK_CONFIG };
  failNextSave = false;
}

export class NetworkError extends Error {
  constructor(message = "Simulated network failure") {
    super(message);
    this.name = "NetworkError";
  }
}

export async function simulateNetwork(isSave = false): Promise<void> {
  await simulateLatency();

  if (isSave && shouldSaveFail()) {
    throw new NetworkError();
  }
}
