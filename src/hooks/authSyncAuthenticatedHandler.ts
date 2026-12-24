import { type User } from "firebase/auth";
import {
  syncAdminStatus,
  type SyncAdminStatusArgs,
} from "./authSyncAdminActions";
import {
  applyAuthenticatedUserState,
  type AuthSyncSetters,
  type AuthenticatedUserSetupActions,
} from "./authSyncStateActions";

type CreateAuthenticatedAuthStateHandlerArgs = Pick<
  AuthSyncSetters,
  "setUser" | "setLoading"
> &
  AuthenticatedUserSetupActions &
  Pick<
    SyncAdminStatusArgs,
    | "setIsAdmin"
    | "setIsAdminLoading"
    | "ensureAccountRecord"
    | "checkIsAdmin"
    | "isMounted"
    | "getCurrentUserId"
  >;

export const createAuthenticatedAuthStateHandler = ({
  setUser,
  setIsAdmin,
  setIsAdminLoading,
  setLoading,
  setCurrentUserId,
  migrateToUserStorage,
  runDateKeyMigrationOnce,
  ensureAccountRecord,
  checkIsAdmin,
  isMounted,
  getCurrentUserId,
}: CreateAuthenticatedAuthStateHandlerArgs) => {
  return (user: User) => {
    applyAuthenticatedUserState(
      user,
      { setUser, setLoading },
      { setCurrentUserId, migrateToUserStorage, runDateKeyMigrationOnce },
    );

    void syncAdminStatus({
      user,
      setIsAdmin,
      setIsAdminLoading,
      ensureAccountRecord,
      checkIsAdmin,
      isMounted,
      getCurrentUserId,
    });
  };
};
