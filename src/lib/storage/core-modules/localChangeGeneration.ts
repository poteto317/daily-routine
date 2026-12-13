import { getCurrentUserId, getUserScopedKey } from "./userScope";
import { runStorageWrite } from "./storageWrite";
import { setLocalDataUpdatedAt } from "./localDataUpdatedAt";
import {
  LOCAL_CHANGE_GENERATION_KEY,
  SYNCED_CHANGE_GENERATION_KEY,
  writeNewChangeGeneration,
} from "./writeChangeGeneration";

/** 未同期の変更があることを示す同期済み世代 */
export const DIRTY_CHANGE_GENERATION = "dirty";

/** 未保存は空文字 */
export const getLocalChangeGeneration = (): string => {
  if (typeof window === "undefined") return "";
  try {
    return (
      localStorage.getItem(getUserScopedKey(LOCAL_CHANGE_GENERATION_KEY)) ?? ""
    );
  } catch {
    return "";
  }
};

/** 未保存とユーザー未確定は null */
export const getSyncedChangeGeneration = (): string | null => {
  if (typeof window === "undefined" || getCurrentUserId() === null) return null;
  try {
    return localStorage.getItem(getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY));
  } catch {
    return null;
  }
};

/** ユーザー未確定のときは書かない */
export const saveSyncedChangeGeneration = (generation: string): void => {
  if (getCurrentUserId() === null) return;
  runStorageWrite(SYNCED_CHANGE_GENERATION_KEY, () => {
    localStorage.setItem(
      getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY),
      generation,
    );
  });
};

const renewLocalChangeGeneration = (): void => {
  writeNewChangeGeneration(
    getUserScopedKey(LOCAL_CHANGE_GENERATION_KEY),
    getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY),
  );
};

/** ローカルの変更として、世代と更新時刻を進める */
export const markLocalDataChanged = (timestamp = Date.now()): void => {
  renewLocalChangeGeneration();
  setLocalDataUpdatedAt(timestamp);
};
