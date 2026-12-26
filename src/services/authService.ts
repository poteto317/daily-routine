import {
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { appConfig } from "@/config";
import { getAuthInstance, isFirebaseConfigured } from "@/lib/firebase";
import { setCurrentUserId } from "@/lib/storage/core";
import { clearLastSignedInUid } from "@/lib/storage/lastSignedInUid";
import {
  shouldUseLocalAuth,
  signInLocalAnonymousUser,
  signInLocalEmailUser,
  signInLocalTestUser,
  signOutLocalUser,
} from "./localAuthService";
import texts from "./locales/ja.json";

/*
 * 認証の窓口。Firebase Auth を使い、Firebase 未設定でローカル認証が有効な
 * 開発環境ではローカル擬似認証（localAuthService.ts）に切り替える。
 */

export { getLocalAuthUser, subscribeLocalAuthUser } from "./localAuthService";

/** Firebase が設定済みなら Auth を返し、未設定なら message のエラーを投げる */
const requireFirebaseAuth = (message: string) => {
  if (!isFirebaseConfigured) throw new Error(message);
  return getAuthInstance();
};

const authenticateWithEmail = async (
  operation: typeof signInWithEmailAndPassword,
  email: string,
  password: string,
): Promise<void> => {
  if (shouldUseLocalAuth()) {
    signInLocalEmailUser(email);
    return;
  }

  const auth = requireFirebaseAuth(texts.authService.firebaseNotConfigured);
  await operation(auth, email, password);
};

export const signInWithEmail = (email: string, password: string) =>
  authenticateWithEmail(signInWithEmailAndPassword, email, password);

export const signUpWithEmail = (email: string, password: string) =>
  authenticateWithEmail(createUserWithEmailAndPassword, email, password);

export const signOutUser = async () => {
  if (shouldUseLocalAuth()) {
    signOutLocalUser();
    return;
  }

  // Firebase の設定有無は確かめず、取得できない場合は getAuthInstance のエラーになる
  const auth = getAuthInstance();
  setCurrentUserId(null);
  // 終わる前にタブを閉じても、次の起動でこのユーザーのデータを先に出さない
  clearLastSignedInUid();
  await firebaseSignOut(auth);
};

export const signInAnonymousUser = async () => {
  if (shouldUseLocalAuth()) {
    signInLocalAnonymousUser();
    return;
  }

  const auth = requireFirebaseAuth(texts.authService.cloudNotConfigured);
  await signInAnonymously(auth);
};

/** テストアカウントでログインする。ローカル擬似認証専用で、Firebase には問い合わせない */
export const signInAsTestUser = async (): Promise<void> => {
  if (!shouldUseLocalAuth()) {
    throw new Error(texts.authService.testAccountLocalOnly);
  }
  signInLocalTestUser(appConfig.auth.testAccount.email);
};
