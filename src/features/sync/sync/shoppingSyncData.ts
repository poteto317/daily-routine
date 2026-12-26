import {
  readShoppingItems,
  saveShoppingItems,
  ShoppingError,
} from "@/features/shopping/storage";
import { STORAGE_KEY_SHOPPING } from "@/features/shopping/storageKeys";
import { canRestoreShoppingItems } from "@/features/shopping/validation";
import type { SyncFeatureEntry } from "./syncFeature";

export const shoppingSyncFeature: SyncFeatureEntry = {
  payloadKeys: ["shoppingItems"],
  storageKeys: [STORAGE_KEY_SHOPPING],
  collect: () => ({ shoppingItems: readShoppingItems() }),
  normalize: ({ shoppingItems }) => {
    // 古い端末からの復元では既存値が読めることだけを確かめ、上書きしない。
    if (shoppingItems === undefined) {
      readShoppingItems();
      return {};
    }
    if (!canRestoreShoppingItems(shoppingItems))
      throw new ShoppingError("invalid");
    return { shoppingItems };
  },
  save: ({ shoppingItems }) => {
    if (shoppingItems !== undefined) saveShoppingItems(shoppingItems);
  },
  hasLocal: ({ shoppingItems }) => shoppingItems.length > 0,
};
