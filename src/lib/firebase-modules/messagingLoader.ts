import type { Messaging } from "firebase/messaging";
import { getFirebaseState } from "./state";

type MessagingSdk = Pick<
  typeof import("firebase/messaging"),
  "deleteToken" | "getToken"
>;

export type LoadedMessaging = MessagingSdk & { messaging: Messaging };

let loading: Promise<LoadedMessaging | null> | null = null;

const initializeMessaging = async (): Promise<LoadedMessaging | null> => {
  const { deleteToken, getMessaging, getToken, isSupported } =
    await import("firebase/messaging");
  const supported = await isSupported();
  const { app } = getFirebaseState();
  if (!supported || !app) return null;
  return { deleteToken, getToken, messaging: getMessaging(app) };
};

/**
 * 通知を使う人だけが読み込むように、最初に使うときに Messaging を用意する。
 * 用意は 1 回だけ行い、同時に呼ばれたら同じ処理を待つ。通信断などで失敗したら、
 * 次に呼ばれたときにやり直す。対応していないときと、設定が無く App を
 * 初期化していないときは null を返し、やり直さない（開いている間は変わらないため）。
 */
export const loadMessaging = (): Promise<LoadedMessaging | null> => {
  loading ??= initializeMessaging().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
};
