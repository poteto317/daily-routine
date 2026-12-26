import { getUserScopedKey } from "./userScope";
import { runStorageWrite } from "./storageWrite";
import {
  LOCAL_DATA_UPDATED_AT_KEY,
  writeLocalDataUpdatedAt,
} from "./writeLocalDataUpdatedAt";

export {
  LOCAL_DATA_UPDATED_AT_EVENT,
  LOCAL_DATA_UPDATED_AT_KEY,
} from "./writeLocalDataUpdatedAt";

export const getLocalDataUpdatedAt = (): number => {
  if (typeof window === "undefined") return 0;

  try {
    const scopedKey = getUserScopedKey(LOCAL_DATA_UPDATED_AT_KEY);
    const stored = localStorage.getItem(scopedKey);
    const parsed = stored ? Number(stored) : 0;

    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
};

export const setLocalDataUpdatedAt = (timestamp: number): void => {
  runStorageWrite(LOCAL_DATA_UPDATED_AT_KEY, () => {
    writeLocalDataUpdatedAt(
      getUserScopedKey(LOCAL_DATA_UPDATED_AT_KEY),
      timestamp,
    );
  });
};
