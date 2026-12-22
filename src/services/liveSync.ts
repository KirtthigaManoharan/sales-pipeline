import type { Deal } from "../types/deal";

const CHANNEL_NAME = "sales-pipeline-live-sync";

export interface DealUpdateEvent {
  type: "DEALS_UPDATED";
  deals: Deal[];
  timestamp: number;
}

type UpdateListener = (event: DealUpdateEvent) => void;

const listeners = new Set<UpdateListener>();

let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") {
    return null;
  }

  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);

    channel.onmessage = (event: MessageEvent<DealUpdateEvent>) => {
      if (event.data?.type === "DEALS_UPDATED") {
        notifyListeners(event.data);
      }
    };
  }

  return channel;
}

function notifyListeners(event: DealUpdateEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (error) {
      console.error("Live update listener failed:", error);
    }
  }
}

export function publishDealUpdates(deals: Deal[]): void {
  if (deals.length === 0) return;

  const event: DealUpdateEvent = {
    type: "DEALS_UPDATED",
    deals,
    timestamp: Date.now(),
  };

  try {
    getChannel()?.postMessage(event);
  } catch (error) {
    console.error("Broadcast failed:", error);
  }

  notifyListeners(event);
}

export function subscribeToUpdates(listener: UpdateListener): () => void {
  getChannel();
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function closeLiveSync(): void {
  channel?.close();
  channel = null;
  listeners.clear();
}
