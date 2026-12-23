import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { getMessaging, isSupported } from "firebase/messaging";
import { getStorage } from "firebase/storage";
import { initializeAppCheckIfBrowser } from "./appCheck";
import { firebaseConfig, isFirebaseConfigured } from "./config";
import { getFirebaseState, setFirebaseState } from "./state";

let messagingInitialization: Promise<void> | null = null;

export const waitForFirebaseMessaging = async (): Promise<void> => {
  await messagingInitialization;
};

export const initializeFirebaseIfConfigured = () => {
  if (!isFirebaseConfigured) return;

  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  setFirebaseState({ app });

  if (typeof window === "undefined") return;

  initializeAppCheckIfBrowser(app);

  setFirebaseState({
    // getAuth はポップアップ認証用の resolver を付ける。付けるとスマホと Safari では、
    // 使わない iframe の読み込みをログイン状態の復元より先に待つため、渡さない。
    // 保存先は getAuth と同じ順にする（省くと既存のログインを見つけられない）。
    auth: initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
    }),
    storage: getStorage(app),
  });

  messagingInitialization = isSupported()
    .then((supported) => {
      const { app: currentApp } = getFirebaseState();
      if (supported && currentApp) {
        setFirebaseState({ messaging: getMessaging(currentApp) });
      }
    })
    .catch(() => {
      // Messaging の未対応や初期化失敗で Firebase Auth と Firestore を止めない。
    });
};
