import { STORAGE_KEY_ROUTINES } from "@/features/routine/storageKeys";
import { USER_DATA_KEYS } from "../userDataKeys";
import {
  LOCAL_CHANGE_GENERATION_KEY,
  SYNCED_CHANGE_GENERATION_KEY,
  writeNewChangeGeneration,
} from "./writeChangeGeneration";

let currentUserId: string | null = null;

const ROUTINES_KEY = STORAGE_KEY_ROUTINES;
const COPIED_ROUTINES_KEY = "_legacy-routines-copy";
const LOCAL_DATA_UPDATED_AT_KEY = "local-data-updated-at";
const LOCAL_DATA_UPDATED_AT_EVENT = "local-data-updated-at-changed";

export const setCurrentUserId = (uid: string | null): void => {
  currentUserId = uid;
};

export const getCurrentUserId = (): string | null => {
  return currentUserId;
};

export const getUserScopedKey = (key: string, uid = currentUserId): string =>
  uid ? `user:${uid}:${key}` : key;

/** 旧版から継承した可能性があるルーティンを起動時の通知同期から除く。 */
export const wasLegacyRoutineStorageCopied = (uid: string): boolean => {
  const marker = getUserScopedKey(COPIED_ROUTINES_KEY, uid);
  if (localStorage.getItem(marker)) return true;

  const legacy = localStorage.getItem(ROUTINES_KEY);
  if (
    legacy === null ||
    legacy !== localStorage.getItem(getUserScopedKey(ROUTINES_KEY, uid))
  ) {
    return false;
  }
  // 旧版で既にコピーされていた場合も、以降の起動で使わないように記録する。
  localStorage.setItem(marker, "true");
  return true;
};

const markMigratedDataChanged = (uid: string): void => {
  writeNewChangeGeneration(
    getUserScopedKey(LOCAL_CHANGE_GENERATION_KEY, uid),
    getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY, uid),
  );
  const timestamp = Date.now();
  localStorage.setItem(
    getUserScopedKey(LOCAL_DATA_UPDATED_AT_KEY, uid),
    String(timestamp),
  );
  window.dispatchEvent(
    new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT, {
      detail: { timestamp },
    }),
  );
};

export const migrateToUserStorage = (uid: string): void => {
  if (typeof window === "undefined") return;

  const migrationKey = `user:${uid}:_migrated`;
  let copied = false;

  try {
    for (const key of USER_DATA_KEYS) {
      const scopedKey = `user:${uid}:${key}`;
      const existingScoped = localStorage.getItem(scopedKey);
      if (existingScoped) continue;

      const oldData = localStorage.getItem(key);
      if (oldData) {
        if (key === ROUTINES_KEY) {
          localStorage.setItem(
            getUserScopedKey(COPIED_ROUTINES_KEY, uid),
            "true",
          );
        }
        localStorage.setItem(scopedKey, oldData);
        copied = true;
      }
    }

    const alreadyMigrated = localStorage.getItem(migrationKey) !== null;
    if (copied) {
      markMigratedDataChanged(uid);
    } else if (!alreadyMigrated) {
      // 前回: 複写後に時計だけ失敗した可能性がある。スコープに値があれば時計だけ再試行
      const hasScoped = USER_DATA_KEYS.some(
        (key) => localStorage.getItem(`user:${uid}:${key}`) !== null,
      );
      if (hasScoped) {
        markMigratedDataChanged(uid);
      }
    }

    localStorage.setItem(migrationKey, "true");
  } catch {
    // 認証完了を止めない（容量不足などで setItem が失敗してもログインは続行）
  }
};
