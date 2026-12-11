import type { Firestore } from "../adminSdk";
import { USERS_COLLECTION } from "../constants";
import { resolveUidByApiKey } from "./apiKeyLookup";
import type { HandlerDeps } from "./handlerDeps";
import type { SyncDocData } from "./syncDoc";
import { applyChanges, type WriteDeps } from "./syncWriter";

/** Firestore に接続する HandlerDeps を作る。時計とサーバー時刻は引数で差し替えられる */
export const createFirestoreHandlerDeps = (
  db: Firestore,
  writeDeps: WriteDeps,
): HandlerDeps => ({
  resolveUid: (key) =>
    resolveUidByApiKey(db, key, {
      nowMs: writeDeps.now(),
      serverTimestamp: writeDeps.serverTimestamp,
    }),
  readData: async (uid, fields) => {
    const ref = db.collection(USERS_COLLECTION).doc(uid);
    const [snapshot] = await db.getAll(ref, { fieldMask: [...fields] });
    return snapshot?.exists ? (snapshot.data() as SyncDocData) : null;
  },
  runWrite: (uid, build, fields) =>
    applyChanges(db, uid, build, writeDeps, fields),
  now: () => new Date(writeDeps.now()),
});
