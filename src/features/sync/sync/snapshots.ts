import { FirebaseError, getSignedInUser } from "@/lib/firebase";
import { saveSyncDataToLocal } from "./localData";
import {
  deleteLatestSyncData,
  deleteSnapshot,
  listSnapshotsNewestFirst,
  readSnapshot,
  saveLatestSyncData,
} from "./snapshotStore";
import { runSnapshotTask } from "./snapshotTaskStatus";
import type { SyncSnapshotMeta } from "./types";
import texts from "../locales/ja.json";

const MAX_SYNC_SNAPSHOTS = 5;
/** 1 回の整理で調べる件数。失敗が続いて増えたときも受信量を抑え、何回かで減らす */
const PRUNE_SCAN_LIMIT = MAX_SYNC_SNAPSHOTS + 5;

/**
 * 最大件数を超えた履歴を、古い方から削除する。
 * 並び順は端末の時計で決まるため、作ったばかりの履歴（keepSnapshotId）は日時によらず残す。
 * 失敗しても次のアップロードの整理で消せるので、呼び出し元へは伝えない。
 */
export const pruneSyncSnapshots = async (
  userId: string,
  keepSnapshotId: string,
): Promise<void> => {
  try {
    const snapshots = await listSnapshotsNewestFirst(userId, PRUNE_SCAN_LIMIT);
    const excess = snapshots
      .filter(({ id }) => id !== keepSnapshotId)
      .slice(MAX_SYNC_SNAPSHOTS - 1);
    const results = await Promise.allSettled(
      excess.map(({ id }) => deleteSnapshot(userId, id)),
    );
    const failure = results.find((result) => result.status === "rejected");
    if (failure) throw failure.reason;
  } catch (error) {
    console.warn(texts.syncConsole.snapshotPruneFailed, error);
  }
};

/** 履歴を新しい順でメタのみ取得する */
export const getSyncSnapshots = (): Promise<SyncSnapshotMeta[]> =>
  runSnapshotTask(
    async () => {
      const user = await getSignedInUser();
      return listSnapshotsNewestFirst(user.uid);
    },
    {
      fallbackMessage: texts.syncError.downloadFailed,
      errorCode: "snapshot-list-failed",
    },
  );

/** 履歴の内容をローカルへ復元し、変更ありの表示を解除する */
export const applySyncSnapshot = (snapshotId: string): Promise<void> =>
  runSnapshotTask(
    async () => {
      const user = await getSignedInUser();
      const snapshot = await readSnapshot(user.uid, snapshotId);
      if (!snapshot) {
        throw new FirebaseError(texts.syncError.noRemoteData, "no-remote-data");
      }
      saveSyncDataToLocal(snapshot.data);
    },
    {
      fallbackMessage: texts.syncError.downloadFailed,
      errorCode: "snapshot-apply-failed",
      successStatus: () => ({
        isSyncing: false,
        lastSyncTime: Date.now(),
        hasRemoteChanges: false,
        hasLocalChanges: false,
        error: null,
      }),
    },
  );

/**
 * 履歴を削除する。一覧に無い ID なら何もしない。
 * 最新の履歴を消したときは、次に新しい履歴を最新の同期データにする
 * （次が無ければ最新の同期データも消す）。
 */
export const deleteSyncSnapshot = (snapshotId: string): Promise<void> =>
  runSnapshotTask(
    async () => {
      const user = await getSignedInUser();
      const snapshots = await listSnapshotsNewestFirst(user.uid);
      const deletedIndex = snapshots.findIndex(
        (snapshot) => snapshot.id === snapshotId,
      );
      if (deletedIndex === -1) return;

      if (deletedIndex !== 0) {
        await deleteSnapshot(user.uid, snapshotId);
        return;
      }

      const nextLatest = snapshots[1];
      if (nextLatest) {
        const fullNext = await readSnapshot(user.uid, nextLatest.id);
        if (!fullNext) {
          throw new FirebaseError(
            texts.syncError.downloadFailed,
            "snapshot-promote-failed",
          );
        }
        // 最新の反映が成功してから履歴を消す（昇格失敗で最新が空になるのを防ぐ）
        await saveLatestSyncData(
          user.uid,
          fullNext.data,
          fullNext.uploadedAt,
          fullNext.deviceId,
        );
        await deleteSnapshot(user.uid, snapshotId);
      } else {
        // 最新削除を先に。失敗時に履歴だけ消えて再実行不能になるのを防ぐ
        await deleteLatestSyncData(user.uid);
        await deleteSnapshot(user.uid, snapshotId);
      }
    },
    {
      fallbackMessage: texts.syncError.uploadFailed,
      errorCode: "snapshot-delete-failed",
    },
  );
