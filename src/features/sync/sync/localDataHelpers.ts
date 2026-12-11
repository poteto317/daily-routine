import { hasRegisteredLocalSyncData } from "./featureRegistry";
import type { SyncPayload } from "./types";

export const createDeviceId = (): string => {
  return `device-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

export const hasAnyLocalSyncData = (data: SyncPayload): boolean =>
  hasRegisteredLocalSyncData(data);
