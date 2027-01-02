import {
  getCurrentUserId,
  getUserScopedKey,
  setStorageItem,
} from "@/lib/storage/core";
import { isSameJson, revertChange } from "./revertChange";
import { offerUndo, type UndoResult } from "./undoOffer";

type DeleteWithUndoParams<T> = {
  /** 削除で書き換わる保存データのキー（利用者ごとの接頭辞は付けない） */
  key: string;
  message: string;
  remove: () => void;
  /** 保存に成功した、戻した後の値を受け取り、画面を合わせる */
  onRestored: (restored: T) => void;
};

type StoredValue =
  { status: "stored"; value: unknown } | { status: "missing" | "unreadable" };

/** 未保存と読み取りの失敗を区別する。失敗を空とみなすと、ほかのデータを消してしまう */
const readStored = (key: string): StoredValue => {
  try {
    const raw = localStorage.getItem(getUserScopedKey(key));
    return raw === null
      ? { status: "missing" }
      : { status: "stored", value: JSON.parse(raw) };
  } catch {
    return { status: "unreadable" };
  }
};

/**
 * 保存データの一部を削除し、元に戻せるように知らせる。
 *
 * 元に戻すときは、削除の前後の差だけを今の保存データに当てるので、後から行った変更は消えない。
 * 保存に失敗して中身が変わらなかったときは知らせない。
 */
export const deleteWithUndo = <T>({
  key,
  message,
  remove,
  onRestored,
}: DeleteWithUndoParams<T>): void => {
  const ownerUid = getCurrentUserId();
  const beforeRead = readStored(key);
  remove();
  const afterRead = readStored(key);
  if (beforeRead.status === "unreadable" || afterRead.status !== "stored") {
    return;
  }

  const after = afterRead.value;
  // 一度も保存していなくても、初期の運動種目は削除できる
  const empty = Array.isArray(after) ? [] : {};
  const before = beforeRead.status === "stored" ? beforeRead.value : empty;
  if (isSameJson(before, after)) return;

  const undo = (): UndoResult => {
    if (getCurrentUserId() !== ownerUid) return "expired";

    const currentRead = readStored(key);
    if (currentRead.status !== "stored") return "failed";

    const current = currentRead.value;
    const restored = revertChange(before, after, current);
    if (isSameJson(restored, current)) {
      // 画面の「元に戻す」などで、もう戻っていることがある
      return isSameJson(current, before) ? "restored" : "superseded";
    }
    if (!setStorageItem(key, restored)) return "failed";

    onRestored(restored as T);
    return "restored";
  };
  offerUndo({ message, undo });
};
