import type { Auth, User } from "firebase/auth";
import { isFirebaseConfigured } from "./config";
import { FirebaseError } from "./error";
import { getFirebaseState } from "./state";
import texts from "../locales/ja.json";

/** 初期化済みの Auth を返す。未初期化なら auth-not-available を投げる */
const requireInitializedAuth = (): Auth => {
  const { auth } = getFirebaseState();
  if (!auth) {
    throw new FirebaseError(
      texts.firebaseAuth.notInitialized,
      "auth-not-available",
    );
  }

  return auth;
};

/**
 * 起動時の照会が終わるのを待って、ログイン中のユーザーを返す。
 * 未ログインなら FirebaseError を投げる。匿名ログインはしない（照会の前に始まった
 * 購読などが、別の匿名ユーザーを作ってログインを置き換えるのを防ぐため）。
 * Firebase の設定が不完全・Auth が未初期化なら FirebaseError を投げる。
 */
export const getSignedInUser = async (): Promise<User> => {
  if (!isFirebaseConfigured) {
    throw new FirebaseError(
      texts.firebaseAuth.configIncomplete,
      "auth/configuration-not-found",
    );
  }

  const auth = requireInitializedAuth();

  await auth.authStateReady();
  if (!auth.currentUser) {
    throw new FirebaseError(
      texts.firebaseAuth.notSignedIn,
      "auth/no-current-user",
    );
  }

  return auth.currentUser;
};

/**
 * ブラウザ上で初期化済みの Auth を返す。
 * サーバー側（window が無い環境）や Auth が未初期化なら FirebaseError を投げる。
 */
export const getAuthInstance = (): Auth => {
  if (typeof window === "undefined") {
    throw new FirebaseError(
      texts.firebaseAuth.serverSideNotAvailable,
      "auth-not-available",
    );
  }

  return requireInitializedAuth();
};
