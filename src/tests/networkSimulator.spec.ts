import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import {
  getNetworkConfig,
  setNetworkConfig,
  resetNetworkConfig,
  getRandomLatency,
  simulateLatency,
  shouldFail,
  shouldSaveFail,
  setFailNextSave,
  simulateNetwork,
  NetworkError,
} from "../services/networkSimulator";

beforeEach(() => {
  resetNetworkConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetNetworkConfig();
});

describe("Network configuration", () => {
  it("should return default configuration", () => {
    expect(getNetworkConfig()).toEqual({
      minDelay: 300,
      maxDelay: 1500,
      failureRate: 10,
    });
  });

  it("should update partial configuration", () => {
    setNetworkConfig({ failureRate: 25 });

    expect(getNetworkConfig()).toEqual({
      minDelay: 300,
      maxDelay: 1500,
      failureRate: 25,
    });
  });

  it("should reject invalid latency range", () => {
    expect(() =>
      setNetworkConfig({
        minDelay: 1500,
        maxDelay: 300,
      }),
    ).toThrow("Invalid latency range");
  });

  it("should reject invalid failure rate", () => {
    expect(() => setNetworkConfig({ failureRate: 110 })).toThrow(
      "Invalid failure rate",
    );
  });

  it("should reset configuration", () => {
    setNetworkConfig({ failureRate: 50 });

    resetNetworkConfig();

    expect(getNetworkConfig().failureRate).toBe(10);
  });
});

describe("Network latency", () => {
  it("should generate latency within configured range", () => {
    for (let i = 0; i < 100; i++) {
      const latency = getRandomLatency();

      expect(latency).toBeGreaterThanOrEqual(300);
      expect(latency).toBeLessThanOrEqual(1500);
    }
  });

  it("should resolve after configured latency", async () => {
    vi.useFakeTimers();

    setNetworkConfig({
      minDelay: 500,
      maxDelay: 500,
    });

    const callback = vi.fn();

    const promise = simulateLatency().then(callback);

    await vi.advanceTimersByTimeAsync(499);

    expect(callback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    await promise;

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("Failure simulation", () => {
  it("should never fail with 0% failure rate", () => {
    setNetworkConfig({ failureRate: 0 });

    expect(shouldFail()).toBe(false);
  });

  it("should always fail with 100% failure rate", () => {
    setNetworkConfig({ failureRate: 100 });

    expect(shouldFail()).toBe(true);
  });

  it("should respect configured failure probability", () => {
    setNetworkConfig({ failureRate: 10 });

    const random = vi.spyOn(Math, "random");

    random.mockReturnValue(0.05);
    expect(shouldFail()).toBe(true);

    random.mockReturnValue(0.5);
    expect(shouldFail()).toBe(false);
  });

  it("should force only the next save to fail", () => {
    setNetworkConfig({ failureRate: 0 });

    setFailNextSave(true);

    expect(shouldSaveFail()).toBe(true);
    expect(shouldSaveFail()).toBe(false);
  });

  it("should not consume forced save failure on read check", () => {
    setNetworkConfig({ failureRate: 0 });

    setFailNextSave(true);

    expect(shouldFail()).toBe(false);
    expect(shouldSaveFail()).toBe(true);
  });
});

describe("Network simulation", () => {
  beforeEach(() => {
    setNetworkConfig({
      minDelay: 0,
      maxDelay: 0,
      failureRate: 0,
    });
  });

  it("should resolve successful requests", async () => {
    await expect(simulateNetwork()).resolves.toBeUndefined();
  });

  it("should reject failed save requests with NetworkError", async () => {
    setNetworkConfig({ failureRate: 100 });

    await expect(simulateNetwork(true)).rejects.toThrow(NetworkError);
  });

  it("should force the next save request to fail", async () => {
    setFailNextSave(true);

    await expect(simulateNetwork(true)).rejects.toThrow(NetworkError);

    await expect(simulateNetwork(true)).resolves.toBeUndefined();
  });

  it("should allow read requests even when failure rate is 100%", async () => {
    setNetworkConfig({ failureRate: 100 });

    await expect(simulateNetwork()).resolves.toBeUndefined();
  });

  it("should not consume forced save failure on read request", async () => {
    setFailNextSave(true);

    await expect(simulateNetwork()).resolves.toBeUndefined();

    await expect(simulateNetwork(true)).rejects.toThrow(NetworkError);
  });
});
