import type { SyncPayload } from "./types";

/** payload サブドキュメント優先、無ければ旧親 data。どちらも無ければ null */
export const resolveSnapshotPayload = (
  legacyData: SyncPayload | undefined,
  payload: { exists: boolean; data?: SyncPayload },
): SyncPayload | null => {
  if (payload.exists && payload.data) return payload.data;
  return legacyData ?? null;
};
