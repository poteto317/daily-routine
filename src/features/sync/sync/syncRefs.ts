import { collection, doc } from "firebase/firestore";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";

/* 同期データの Firestore 参照。それぞれに保存する内容は snapshotStore.ts の先頭に書いてある */

const USERS_COLLECTION = "users";
const SYNC_SNAPSHOTS_SUBCOLLECTION = "syncSnapshots";
const DAILY_HISTORY_SUBCOLLECTION = "dailyHistory";

export const getLatestSyncDataRef = (userId: string) =>
  doc(getFirestoreInstance(), USERS_COLLECTION, userId);

export const getLatestDailyHistoryCollectionRef = (userId: string) =>
  collection(
    getFirestoreInstance(),
    USERS_COLLECTION,
    userId,
    DAILY_HISTORY_SUBCOLLECTION,
  );

export const getLatestDailyHistoryMonthRef = (
  userId: string,
  monthKey: string,
) => doc(getLatestDailyHistoryCollectionRef(userId), monthKey);

export const getSyncSnapshotsCollectionRef = (userId: string) =>
  collection(
    getFirestoreInstance(),
    USERS_COLLECTION,
    userId,
    SYNC_SNAPSHOTS_SUBCOLLECTION,
  );

export const getSnapshotRef = (userId: string, snapshotId: string) =>
  doc(getSyncSnapshotsCollectionRef(userId), snapshotId);

export const getSnapshotPayloadRef = (userId: string, snapshotId: string) =>
  doc(getSnapshotRef(userId, snapshotId), "payload", "main");

export const getSnapshotDailyHistoryCollectionRef = (
  userId: string,
  snapshotId: string,
) =>
  collection(
    getFirestoreInstance(),
    USERS_COLLECTION,
    userId,
    SYNC_SNAPSHOTS_SUBCOLLECTION,
    snapshotId,
    DAILY_HISTORY_SUBCOLLECTION,
  );

export const getSnapshotDailyHistoryMonthRef = (
  userId: string,
  snapshotId: string,
  monthKey: string,
) => doc(getSnapshotDailyHistoryCollectionRef(userId, snapshotId), monthKey);
