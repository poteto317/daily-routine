import type { FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
} from "firebase/app-check";

type AppCheckDebugGlobal = typeof globalThis & {
  FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
};

let appCheckReady = false;
const appCheckInitializedApps = new WeakSet<FirebaseApp>();

const readSiteKey = (raw: string | undefined): string | null => {
  if (typeof raw !== "string") return null;
  const siteKey = raw.trim();
  if (siteKey === "" || siteKey.startsWith("your-")) return null;
  return siteKey;
};

const isLocalDebugHost = (hostname: string): boolean =>
  hostname === "localhost" ||
  hostname === "127.0.0.1" ||
  hostname === "::1" ||
  hostname === "[::1]";

/** ローカルホストで、開発者が値を入れていなければ SDK のデバッグ表示を有効にする */
const enableLocalDebugFlagIfUnset = () => {
  if (!isLocalDebugHost(window.location.hostname)) return;
  const debugGlobal = globalThis as AppCheckDebugGlobal;
  if (debugGlobal.FIREBASE_APPCHECK_DEBUG_TOKEN === undefined) {
    debugGlobal.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
};

/** App Check が初期化済みか。サイトキー欠落や未初期化なら false */
export const isAppCheckReady = (): boolean => appCheckReady;

/**
 * ブラウザでサイトキーがあるときだけ App Check を 1 回初期化する。
 * サイトキーが無いときはデバッグプロバイダへ倒さず、準備なしのままにする。
 */
export const initializeAppCheckIfBrowser = (app: FirebaseApp): void => {
  if (typeof window === "undefined") return;
  if (appCheckInitializedApps.has(app)) return;

  const enterpriseKey = readSiteKey(
    process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY,
  );
  const siteKey =
    enterpriseKey ??
    readSiteKey(process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY);
  if (!siteKey) {
    appCheckReady = false;
    return;
  }

  enableLocalDebugFlagIfUnset();
  initializeAppCheck(app, {
    provider: enterpriseKey
      ? new ReCaptchaEnterpriseProvider(enterpriseKey)
      : new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
  appCheckInitializedApps.add(app);
  appCheckReady = true;
};
