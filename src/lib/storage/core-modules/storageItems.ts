import { getUserScopedKey } from "./userScope";
import { cloneDefaultValue, parseStorageValue } from "./storageValueGuard";
import { runStorageWrite } from "./storageWrite";
import { isSyncBatchActive } from "./storageBatch";
import {
  LOCAL_DATA_UPDATED_AT_KEY,
  setLocalDataUpdatedAt,
} from "./localDataUpdatedAt";
import { markLocalDataChanged } from "./localChangeGeneration";

export type SetStorageItemOptions = {
  skipLocalDataUpdatedAt?: boolean;
};

const getResolvedStorageKey = (key: string, scoped = true): string =>
  scoped ? getUserScopedKey(key) : key;

const shouldUpdateLocalDataTimestamp = (
  key: string,
  options?: SetStorageItemOptions,
): boolean =>
  !options?.skipLocalDataUpdatedAt &&
  !isSyncBatchActive() &&
  key !== LOCAL_DATA_UPDATED_AT_KEY;

/** 中身が変わらない書き込みは、変更の世代を進めず更新時刻だけを書く */
const updateLocalDataTimestampIfNeeded = (
  key: string,
  changed: boolean,
  options?: SetStorageItemOptions,
): void => {
  if (!shouldUpdateLocalDataTimestamp(key, options)) return;

  if (changed) {
    markLocalDataChanged();
  } else {
    setLocalDataUpdatedAt(Date.now());
  }
};

const writeSerializedItem = <T>(
  key: string,
  resolvedKey: string,
  value: T,
  options?: SetStorageItemOptions,
): void => {
  const serialized = JSON.stringify(value);
  const changed = localStorage.getItem(resolvedKey) !== serialized;
  localStorage.setItem(resolvedKey, serialized);
  updateLocalDataTimestampIfNeeded(key, changed, options);
};

const deleteItem = (
  key: string,
  resolvedKey: string,
  options?: SetStorageItemOptions,
): void => {
  const changed = localStorage.getItem(resolvedKey) !== null;
  localStorage.removeItem(resolvedKey);
  updateLocalDataTimestampIfNeeded(key, changed, options);
};

export const getStorageItem = <T>(key: string, defaultValue: T): T => {
  if (typeof window === "undefined") return cloneDefaultValue(defaultValue);

  try {
    return parseStorageValue(
      localStorage.getItem(getResolvedStorageKey(key)),
      defaultValue,
    );
  } catch {
    return cloneDefaultValue(defaultValue);
  }
};

export const getUnscopedStorageItem = <T>(key: string, defaultValue: T): T => {
  if (typeof window === "undefined") return cloneDefaultValue(defaultValue);

  try {
    return parseStorageValue(
      localStorage.getItem(getResolvedStorageKey(key, false)),
      defaultValue,
    );
  } catch {
    return cloneDefaultValue(defaultValue);
  }
};

/**
 * JSON.parseせずに生文字列を返すunscoped getter。
 * JSONエンコードされていない旧形式の後方互換読み取り専用。
 */
export const getRawUnscopedStorageItem = (key: string): string | null => {
  if (typeof window === "undefined") return null;

  try {
    return localStorage.getItem(getResolvedStorageKey(key, false));
  } catch {
    return null;
  }
};

/**
 * JSON.parseせずに生文字列を返すスコープ付き getter。
 * JSONエンコードされていない旧形式の後方互換読み取り専用。
 */
export const getRawScopedStorageItem = (key: string): string | null => {
  if (typeof window === "undefined") return null;

  try {
    return localStorage.getItem(getResolvedStorageKey(key, true));
  } catch {
    return null;
  }
};

export const setStorageItem = <T>(
  key: string,
  value: T,
  options?: SetStorageItemOptions,
): boolean => {
  return runStorageWrite(key, () => {
    writeSerializedItem(key, getResolvedStorageKey(key), value, options);
  });
};

export const setUnscopedStorageItem = <T>(
  key: string,
  value: T,
  options?: SetStorageItemOptions,
): void => {
  runStorageWrite(key, () => {
    writeSerializedItem(key, getResolvedStorageKey(key, false), value, options);
  });
};

export const removeStorageItem = (
  key: string,
  options?: SetStorageItemOptions,
): void => {
  runStorageWrite(key, () => {
    deleteItem(key, getResolvedStorageKey(key), options);
  });
};

export const removeUnscopedStorageItem = (
  key: string,
  options?: SetStorageItemOptions,
): void => {
  runStorageWrite(key, () => {
    deleteItem(key, getResolvedStorageKey(key, false), options);
  });
};
