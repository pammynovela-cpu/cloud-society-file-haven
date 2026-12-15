import { cloudStorageProvider } from "./cloud-provider";
import type { StorageProvider } from "./types";

// Single place that chooses the storage backend. Swap the provider here.
export const storage: StorageProvider = cloudStorageProvider;
export type { StorageCapacity, StorageProvider } from "./types";
