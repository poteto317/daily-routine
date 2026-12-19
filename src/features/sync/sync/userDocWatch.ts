import {
  doc,
  onSnapshot,
  type DocumentSnapshot,
  type FirestoreError,
  type Unsubscribe,
} from "firebase/firestore";
import { getOrCreateUser } from "@/lib/firebase";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";

type UserDocListener = {
  onData: (snapshot: DocumentSnapshot) => void;
  onError: (error: FirestoreError) => void;
};

const listeners = new Map<symbol, UserDocListener>();
let firestoreUnsub: Unsubscribe | null = null;
let ensurePromise: Promise<void> | null = null;

const attachFirestoreListen = (uid: string): void => {
  if (firestoreUnsub || listeners.size === 0) return;
  const firestore = getFirestoreInstance();
  const docRef = doc(firestore, "users", uid);
  firestoreUnsub = onSnapshot(
    docRef,
    (snapshot) => {
      for (const listener of listeners.values()) {
        listener.onData(snapshot);
      }
    },
    (error) => {
      for (const listener of listeners.values()) {
        listener.onError(error);
      }
    },
  );
};

const runEnsureOnce = async (): Promise<void> => {
  try {
    const user = await getOrCreateUser();
    if (listeners.size === 0 || firestoreUnsub) return;
    attachFirestoreListen(user.uid);
  } catch {
    // getOrCreateUser 失敗は現行どおり status を変えない
  }
};

const awaitEnsure = async (): Promise<void> => {
  if (ensurePromise) {
    await ensurePromise;
    return;
  }
  ensurePromise = runEnsureOnce().finally(() => {
    ensurePromise = null;
  });
  await ensurePromise;
};

/**
 * listen 未確立のまま共有試行が終わったら、残購読があるときだけもう 1 回試す。
 * 成功するまでループはしない（失敗の連打を避ける）。
 */
const ensureListening = async (): Promise<void> => {
  if (firestoreUnsub || listeners.size === 0) return;
  await awaitEnsure();
  if (firestoreUnsub || listeners.size === 0) return;
  await awaitEnsure();
};

/**
 * users/{uid} の onSnapshot をアプリ全体で 1 本に共有する。
 * 呼び出し直後に解除関数を返す（getOrCreateUser 待ち中でもキャンセル可）。
 */
export const subscribeUserDoc = (listener: UserDocListener): Unsubscribe => {
  const id = Symbol("userDocListener");
  listeners.set(id, listener);
  void ensureListening();

  return () => {
    listeners.delete(id);
    if (listeners.size > 0) return;
    firestoreUnsub?.();
    firestoreUnsub = null;
  };
};

/** テスト用: モジュール状態を初期化する */
export const resetUserDocWatchForTests = (): void => {
  listeners.clear();
  firestoreUnsub?.();
  firestoreUnsub = null;
  ensurePromise = null;
};
