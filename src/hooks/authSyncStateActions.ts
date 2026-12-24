import { type Dispatch, type SetStateAction } from "react";
import { type User } from "firebase/auth";

type SetUser = Dispatch<SetStateAction<User | null>>;
type SetIsAdmin = Dispatch<SetStateAction<boolean>>;
type SetLoading = Dispatch<SetStateAction<boolean>>;
type SetIsAdminLoading = Dispatch<SetStateAction<boolean>>;

export type AuthSyncSetters = {
  setUser: SetUser;
  setIsAdmin: SetIsAdmin;
  setLoading: SetLoading;
  setIsAdminLoading: SetIsAdminLoading;
};

/** ユーザー別の保存領域を使う前の準備処理。繰り返しても結果は変わらない */
export type AuthenticatedUserSetupActions = {
  setCurrentUserId: (uid: string | null) => void;
  migrateToUserStorage: (uid: string) => void;
  runDateKeyMigrationOnce: (uid: string) => void;
};

/** ユーザー別の保存領域を使えるようにする。同じユーザーで繰り返してもよい */
export const prepareUserStorage = (
  uid: string,
  setupActions: AuthenticatedUserSetupActions,
): void => {
  setupActions.setCurrentUserId(uid);
  setupActions.migrateToUserStorage(uid);
  // ユーザースコープが確定してから移行する。先に走らせるとスコープ外の
  // キーを読んでしまい、何も移せない。
  setupActions.runDateKeyMigrationOnce(uid);
};

export const applyAuthenticatedUserState = (
  user: User,
  setters: Pick<AuthSyncSetters, "setUser" | "setLoading">,
  setupActions: AuthenticatedUserSetupActions,
): void => {
  prepareUserStorage(user.uid, setupActions);
  setters.setUser(user);
  setters.setLoading(false);
};

export const applySignedOutUserState = (
  setters: AuthSyncSetters,
  setCurrentUserId: (uid: string | null) => void,
): void => {
  setCurrentUserId(null);
  setters.setIsAdmin(false);
  setters.setUser(null);
  setters.setLoading(false);
  setters.setIsAdminLoading(false);
};
