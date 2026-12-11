import { type WeightHistory } from "@/types/routine";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_WEIGHT } from "./storageKeys";

const DEFAULT_WEIGHT_HISTORY: WeightHistory = {};

export const getWeightHistory = (): WeightHistory => {
  return getStorageItem<WeightHistory>(
    STORAGE_KEY_WEIGHT,
    DEFAULT_WEIGHT_HISTORY,
  );
};

export const saveWeightHistory = (history: WeightHistory): void => {
  setStorageItem(STORAGE_KEY_WEIGHT, history);
};
