import { getUserScopedKey } from "./userScope";
import { cloneDefaultValue, parseStorageValue } from "./storageValueGuard";
import { runStorageWrite } from "./storageWrite";
import {
  isSyncBatchActive,
  recordRestoreWrite,
  runScopedWrite,
} from "./storageBatch";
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

const shouldRecordStorageWrite = (
  key: string,
  options?: SetStorageItemOptions,
): boolean =>
  !options?.skipLocalDataUpdatedAt &&
  !isSyncBatchActive() &&
  key !== LOCAL_DATA_UPDATED_AT_KEY;

/** 中身が変わらない書き込みは、変更の世代を進めず更新時刻だけを書く */
const recordStorageWriteIfNeeded = (
  key: string,
  changed: boolean,
  options?: SetStorageItemOptions,
): void => {
  if (!shouldRecordStorageWrite(key, options)) return;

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
  const before = localStorage.getItem(resolvedKey);
  localStorage.setItem(resolvedKey, serialized);
  recordRestoreWrite(key, resolvedKey, before, serialized);
  recordStorageWriteIfNeeded(key, before !== serialized, options);
};

const deleteItem = (
  key: string,
  resolvedKey: string,
  options?: SetStorageItemOptions,
): void => {
  const before = localStorage.getItem(resolvedKey);
  localStorage.removeItem(resolvedKey);
  recordRestoreWrite(key, resolvedKey, before, null);
  recordStorageWriteIfNeeded(key, before !== null, options);
};

const readRawItem = (key: string, scoped: boolean): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getResolvedStorageKey(key, scoped));
  } catch {
    return null;
  }
};

const readItem = <T>(key: string, defaultValue: T, scoped: boolean): T => {
  try {
    return parseStorageValue(readRawItem(key, scoped), defaultValue);
  } catch {
    return cloneDefaultValue(defaultValue);
  }
};

export const getStorageItem = <T>(key: string, defaultValue: T): T =>
  readItem(key, defaultValue, true);

export const getUnscopedStorageItem = <T>(key: string, defaultValue: T): T =>
  readItem(key, defaultValue, false);

/** JSON エンコードされていない旧形式の読み取り専用。 */
export const getRawUnscopedStorageItem = (key: string): string | null =>
  readRawItem(key, false);

export const getRawScopedStorageItem = (key: string): string | null =>
  readRawItem(key, true);

export const setStorageItem = <T>(
  key: string,
  value: T,
  options?: SetStorageItemOptions,
): boolean => {
  return runScopedWrite(key, () => {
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
  runScopedWrite(key, () => {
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
