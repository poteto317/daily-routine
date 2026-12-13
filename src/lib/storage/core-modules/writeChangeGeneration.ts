import { runStorageWrite } from "./storageWrite";

export const LOCAL_CHANGE_GENERATION_KEY = "local-change-generation";
export const SYNCED_CHANGE_GENERATION_KEY = "synced-change-generation";

/** 世代を新しい値にする。失敗したら同期済み世代を消して未同期の側に倒す */
export const writeNewChangeGeneration = (
  generationKey: string,
  syncedKey: string,
): void => {
  const saved = runStorageWrite(generationKey, () => {
    localStorage.setItem(
      generationKey,
      `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  });
  if (saved || typeof window === "undefined") return;
  try {
    localStorage.removeItem(syncedKey);
  } catch {
    // 削除もできない環境では保存失敗の通知だけが残る
  }
};
