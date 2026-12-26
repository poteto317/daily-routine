import { FirebaseError, getSignedInUser } from "@/lib/firebase";
import { getCurrentUserId, setCurrentUserId } from "@/lib/storage/core";
import texts from "../locales/ja.json";

const userChanged = () =>
  new FirebaseError(texts.syncError.restoreUserChanged, "restore-user-changed");

/** 認証待ちの間に切り替わった利用者を上書きせず、復元先を確定する。 */
export async function getRestoreUserId(signal: AbortSignal): Promise<string> {
  const initial = getCurrentUserId();
  const { uid } = await getSignedInUser();
  signal.throwIfAborted();
  if (getCurrentUserId() !== initial || (initial !== null && initial !== uid))
    throw userChanged();
  if (initial === null) setCurrentUserId(uid);
  return uid;
}

/** 受信後に利用者が変わっていたらどの機能の復元も始めない。 */
export function assertRestoreUser(uid: string): void {
  if (getCurrentUserId() !== uid) throw userChanged();
}
