import { FirebaseError, getSignedInUser } from "@/lib/firebase";
import { assertRestoreUser, getRestoreUserId } from "./restoreUser";
import { saveSyncDataToLocal } from "./localData";
import {
  deleteSnapshot,
  deleteSnapshotAndPromoteNext,
  deleteSnapshotDirectly,
  listSnapshotsNewestFirst,
  readSnapshot,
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
      excess.map(({ id, dailyHistoryMonths }) =>
        deleteSnapshot(userId, id, dailyHistoryMonths),
      ),
    );
    const failure = results.find((result) => result.status === "rejected");
    if (failure) throw failure.reason;
  } catch (error) {
    console.warn(texts.syncConsole.snapshotPruneFailed, error);
  }
};

/** 認証待ちも履歴操作の時間制限に含め、時間切れ後は読み込みを開始しない。 */
const withSnapshotUser =
  <T>(task: (userId: string, signal: AbortSignal) => Promise<T>) =>
  async (signal: AbortSignal): Promise<T> => {
    const user = await getSignedInUser();
    signal.throwIfAborted();
    return task(user.uid, signal);
  };

/** 履歴を新しい順でメタのみ取得する */
export const getSyncSnapshots = (): Promise<SyncSnapshotMeta[]> =>
  runSnapshotTask(
    withSnapshotUser((userId) => listSnapshotsNewestFirst(userId)),
    {
      fallbackMessage: texts.syncError.downloadFailed,
      errorCode: "snapshot-list-failed",
    },
  );

/** 履歴の内容をローカルへ復元し、変更ありの表示を解除する */
export const applySyncSnapshot = (snapshotId: string): Promise<void> =>
  runSnapshotTask(
    async (signal) => {
      const userId = await getRestoreUserId(signal);
      signal.throwIfAborted();
      const snapshot = await readSnapshot(userId, snapshotId);
      // 時間切れの後に届いた履歴で、端末のデータを上書きしない
      signal.throwIfAborted();
      if (!snapshot) {
        throw new FirebaseError(texts.syncError.noRemoteData, "no-remote-data");
      }
      assertRestoreUser(userId);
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
 * 最新の履歴を消し、次に新しい履歴（無ければ空）を最新の同期データにする。
 * 一覧を読んだ後に同期データが更新されていたら、同期データには触らない
 */
const deleteLatestSnapshot = async (
  userId: string,
  latest: SyncSnapshotMeta,
  nextLatest: SyncSnapshotMeta | undefined,
  signal: AbortSignal,
): Promise<void> => {
  const fullNext = nextLatest
    ? await readSnapshot(userId, nextLatest.id)
    : null;
  signal.throwIfAborted();
  if (nextLatest && !fullNext) {
    throw new FirebaseError(
      texts.syncError.downloadFailed,
      "snapshot-promote-failed",
    );
  }
  await deleteSnapshotAndPromoteNext(userId, latest, fullNext, signal);
};

/**
 * 履歴を削除する。一覧に無い ID なら何もしない。
 * 最新の履歴を消したときは、次に新しい履歴を最新の同期データにする
 * （次が無ければ最新の同期データも消す。その間に更新されていたら触らない）。
 */
export const deleteSyncSnapshot = (snapshotId: string): Promise<void> =>
  runSnapshotTask(
    withSnapshotUser(async (userId, signal) => {
      const snapshots = await listSnapshotsNewestFirst(userId);
      signal.throwIfAborted();
      const [latest, nextLatest] = snapshots;
      const target = snapshots.find(({ id }) => id === snapshotId);
      if (latest?.id === snapshotId) {
        await deleteLatestSnapshot(userId, latest, nextLatest, signal);
      } else if (target) {
        await deleteSnapshotDirectly(
          userId,
          snapshotId,
          target.dailyHistoryMonths,
        );
      }
    }),
    {
      fallbackMessage: texts.syncError.uploadFailed,
      errorCode: "snapshot-delete-failed",
    },
  );
