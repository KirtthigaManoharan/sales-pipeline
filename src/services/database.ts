import { openDB } from "idb";
import type { DBSchema, IDBPDatabase } from "idb";

import type { UpdateStageRequest } from "../types/api";
import type { Deal } from "../types/deal";
import type { User } from "../types/user";

import {
  normalizeDeal,
  validateDealChange,
  projectDealChange,
  isChangeSatisfied,
} from "../utils/dealRules";
import { generateDeals } from "../utils/generateDeals";
import { generateUsers } from "../utils/generateUsers";

const DB_NAME = "sales-pipeline";
const DB_VERSION = 1;

interface PipelineDB extends DBSchema {
  deals: {
    key: string;
    value: Deal;
  };

  users: {
    key: string;
    value: User;
  };

  metadata: {
    key: string;
    value: {
      key: string;
      value: boolean;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<PipelineDB>> | null = null;

export type DealUpdateResult =
  | {
      status: "SUCCESS";
      deal: Deal;
    }
  | {
      status: "NOT_FOUND";
    }
  | {
      status: "CONFLICT";
      currentDeal: Deal;
    }
  | { status: "INVALID_INPUT"; message: string };

export function getDatabase() {
  if (!dbPromise) {
    dbPromise = openDB<PipelineDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore("deals", {
          keyPath: "id",
        });

        db.createObjectStore("users", {
          keyPath: "id",
        });

        db.createObjectStore("metadata", {
          keyPath: "key",
        });
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

export async function initializeDatabase(): Promise<void> {
  const db = await getDatabase();

  const tx = db.transaction(["deals", "users", "metadata"], "readwrite");

  const metadataStore = tx.objectStore("metadata");

  const initialized = await metadataStore.get("initialized");

  if (initialized?.value) {
    // One-time data migration, without reseeding or changing deal versions.
    if (!(await metadataStore.get("deal-details-v2"))?.value) {
      const store = tx.objectStore("deals");
      const existing = await store.getAll();
      const changed = existing
        .map(normalizeDeal)
        .filter((deal, i) => deal !== existing[i]);
      for (let i = 0; i < changed.length; i += 1000) {
        await Promise.all(
          changed.slice(i, i + 1000).map((deal) => store.put(deal)),
        );
      }
      await metadataStore.put({ key: "deal-details-v2", value: true });
    }
    await tx.done;
    return;
  }
  console.log("Fresh database. Starting dataset generation.");

  console.time("Dataset generation");

  const users = generateUsers();
  const deals = generateDeals(users);

  console.timeEnd("Dataset generation");

  const userStore = tx.objectStore("users");
  const dealStore = tx.objectStore("deals");

  console.time("Database insertion");

  // Batch insert users and deals to improve performance (Instead of awaiting each request individually, we queue multiple requests together.)

  await Promise.all(users.map((user) => userStore.put(user)));

  const BATCH_SIZE = 1000; // Batching limits the number of outstanding requests else it can cause peak memory consumption

  for (let i = 0; i < deals.length; i += BATCH_SIZE) {
    const batch = deals.slice(i, i + BATCH_SIZE);

    await Promise.all(batch.map((deal) => dealStore.put(deal)));
  }

  await metadataStore.put({
    key: "initialized",
    value: true,
  });

  await metadataStore.put({ key: "deal-details-v2", value: true });
  await tx.done;
  console.timeEnd("Database insertion");
}

export async function getAllDeals(): Promise<Deal[]> {
  const db = await getDatabase();

  return (await db.getAll("deals")).map(normalizeDeal);
}

export async function getAllUsers(): Promise<User[]> {
  const db = await getDatabase();

  return db.getAll("users");
}

export async function getDealById(id: string): Promise<Deal | undefined> {
  const db = await getDatabase();

  const deal = await db.get("deals", id);
  return deal ? normalizeDeal(deal) : undefined;
}

export async function updateDealStage(
  request: UpdateStageRequest,
): Promise<DealUpdateResult> {
  const db = await getDatabase();

  const tx = db.transaction("deals", "readwrite");
  const store = tx.objectStore("deals");

  // Read the latest deal inside the transaction
  const storedDeal = await store.get(request.dealId);
  const existingDeal = storedDeal ? normalizeDeal(storedDeal) : undefined;

  // Check whether the deal exists
  if (!existingDeal) {
    await tx.done;

    return {
      status: "NOT_FOUND",
    };
  }

  // Validate the version
  if (existingDeal.version !== request.expectedVersion) {
    await tx.done;

    return {
      status: "CONFLICT",
      currentDeal: existingDeal,
    };
  }

  // Enforce business rules against the latest record inside this transaction.
  const validationError = validateDealChange(existingDeal, request);
  if (validationError) {
    await tx.done;
    return { status: "INVALID_INPUT", message: validationError };
  }
  if (isChangeSatisfied(existingDeal, request)) {
    await tx.done;
    return { status: "SUCCESS", deal: existingDeal };
  }

  const updatedDeal: Deal = {
    ...projectDealChange(existingDeal, request),
    version: existingDeal.version + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: request.updatedBy,
  };

  // Persist the updated deal
  await store.put(updatedDeal); //Waits for the individual write request to succeed

  // Wait until the transaction is committed
  await tx.done;

  return {
    status: "SUCCESS",
    deal: updatedDeal,
  };
}
