import { FirebaseError } from "@/lib/firebase";
import { getSyncErrorMessage } from "./errorMessage";
import { setSyncStatus } from "./statusStore";

/** 状態に記録した文言を、呼び出し側へ伝える例外にも使う。 */
export const recordSyncFailure = (
  error: unknown,
  fallbackMessage: string,
  errorCode: string,
): FirebaseError => {
  const message = getSyncErrorMessage(error, fallbackMessage);
  setSyncStatus({ isSyncing: false, error: message });
  return new FirebaseError(message, errorCode);
};
