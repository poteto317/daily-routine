import { useEffect } from "react";
import type { User } from "firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import { getAuthInstance, isFirebaseConfigured } from "@/lib/firebase";
import { subscribeLocalAuthUser } from "@/services/authService";
import type { AuthSyncDeps } from "@/hooks/authSyncDeps";
import { restoreProvisionalUser } from "./provisionalUser";

type UseAuthSyncSubscriptionArgs = {
  handleAuthStateChanged: (user: User | null) => void;
  setLoading: (value: boolean) => void;
  setIsAdminLoading: (value: boolean) => void;
  setProvisionalUid: (uid: string | null) => void;
  deps: AuthSyncDeps;
};

export const useAuthSyncSubscription = ({
  handleAuthStateChanged,
  setLoading,
  setIsAdminLoading,
  setProvisionalUid,
  deps,
}: UseAuthSyncSubscriptionArgs) => {
  useEffect(() => {
    // effectはStrict Modeでmount→cleanup→mountと二重実行されるため冪等に保つ。
    // 「初回のみ実行する」ためのrefガードを入れると、2回目のmountで
    // 購読処理もcleanup関数を返す処理も一切行われなくなり、1回目のmountの
    // cleanupで解除されたリスナーが二度と再登録されない不具合になる。
    if (!isFirebaseConfigured && deps.isLocalAuthEnabled) {
      return subscribeLocalAuthUser(handleAuthStateChanged);
    }

    if (!isFirebaseConfigured) {
      const timer = setTimeout(() => {
        setLoading(false);
        setIsAdminLoading(false);
      }, 0);
      return () => {
        clearTimeout(timer);
      };
    }

    try {
      const auth = getAuthInstance();
      restoreProvisionalUser(setProvisionalUid);
      return onAuthStateChanged(auth, handleAuthStateChanged);
    } catch {
      const timer = setTimeout(() => {
        setProvisionalUid(null);
        setLoading(false);
        setIsAdminLoading(false);
      }, 0);

      return () => {
        clearTimeout(timer);
      };
    }
  }, [
    deps,
    handleAuthStateChanged,
    setLoading,
    setIsAdminLoading,
    setProvisionalUid,
  ]);
};
