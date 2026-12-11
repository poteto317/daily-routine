import { STORAGE_KEY_ROUTINES } from "@/features/routine/storageKeys";
import { USER_DATA_KEYS } from "../userDataKeys";

let currentUserId: string | null = null;

const ROUTINES_KEY = STORAGE_KEY_ROUTINES;
const COPIED_ROUTINES_KEY = "_legacy-routines-copy";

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

export const migrateToUserStorage = (uid: string): void => {
  if (typeof window === "undefined") return;

  const migrationKey = `user:${uid}:_migrated`;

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
    }
  }

  localStorage.setItem(migrationKey, "true");
};
