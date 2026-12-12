import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { type User } from "firebase/auth";
import {
  getCurrentUserId,
  migrateToUserStorage,
  setCurrentUserId,
} from "@/lib/storage/core";
import { runDateKeyMigrationOnce } from "@/lib/dateKeyMigration";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import { createAuthStateChangedHandler } from "./authSyncHandlers";

export type UseAuthSyncParams = {
  setUser: Dispatch<SetStateAction<User | null>>;
  setIsAdmin: Dispatch<SetStateAction<boolean>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
  setIsAdminLoading: Dispatch<SetStateAction<boolean>>;
};

export const useAuthStateChangedHandler = ({
  setUser,
  setIsAdmin,
  setLoading,
  setIsAdminLoading,
  deps,
}: UseAuthSyncParams & { deps: AuthSyncDeps }) => {
  const mountedRef = useRef(true);
  const isMounted = useCallback(() => mountedRef.current, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  return useCallback(
    (user: User | null) => {
      const functionsUrl = process.env.NEXT_PUBLIC_FUNCTIONS_URL;
      const routines =
        user && functionsUrl
          ? deps.getNotificationBootstrapRoutines(user.uid)
          : null;

      createAuthStateChangedHandler({
        setUser,
        setIsAdmin,
        setIsAdminLoading,
        setLoading,
        setCurrentUserId,
        getCurrentUserId,
        migrateToUserStorage,
        runDateKeyMigrationOnce,
        ensureAccountRecord: deps.ensureAccountRecord,
        checkIsAdmin: deps.checkIsAdmin,
        isMounted,
      })(user);

      if (user && routines && functionsUrl) {
        void deps.syncRoutinesToFirebase(routines, functionsUrl, user.uid);
      }
    },
    [deps, isMounted, setIsAdmin, setIsAdminLoading, setLoading, setUser],
  );
};
