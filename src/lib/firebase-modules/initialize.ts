import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { initializeAppCheckIfBrowser } from "./appCheck";
import { firebaseConfig, isFirebaseConfigured } from "./config";
import { setFirebaseState } from "./state";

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
  });
};
