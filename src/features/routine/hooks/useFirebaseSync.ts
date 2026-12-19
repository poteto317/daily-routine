import { useEffect } from "react";
import { isFirebaseConfigured } from "@/lib/firebase";
import { watchRemoteChanges } from "@/features/sync/homeSync";

/** リモート変更の同期購読（認証は共有購読内の getOrCreateUser に一本化） */
export const useFirebaseSync = () => {
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsubscribe = watchRemoteChanges(() => {});
    return () => {
      unsubscribe();
    };
  }, []);
};
