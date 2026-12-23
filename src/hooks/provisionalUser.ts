import { runDateKeyMigrationOnce } from "@/lib/dateKeyMigration";
import { migrateToUserStorage, setCurrentUserId } from "@/lib/storage/core";
import {
  clearLastSignedInUid,
  getLastSignedInUid,
  saveLastSignedInUid,
} from "@/lib/storage/lastSignedInUid";
import { prepareUserStorage } from "./authSyncStateActions";

/**
 * 前回ログインしていたユーザーのデータを、認証の照会が終わる前に使えるようにする。
 * 記録が無ければ何もしない。準備は繰り返しても結果が変わらない。
 */
export const restoreProvisionalUser = (
  setProvisionalUid: (uid: string | null) => void,
): void => {
  const uid = getLastSignedInUid();
  if (!uid) return;

  prepareUserStorage(uid, {
    setCurrentUserId,
    migrateToUserStorage,
    runDateKeyMigrationOnce,
  });
  setProvisionalUid(uid);
};

/** 照会の結果を、次の起動のために記録する。未ログインなら記録を消す */
export const rememberAuthResult = (uid: string | null): void => {
  if (uid) saveLastSignedInUid(uid);
  else clearLastSignedInUid();
};
