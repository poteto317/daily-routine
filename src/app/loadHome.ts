import { getAuthInstance, isFirebaseConfigured } from "@/lib/firebase";
import { getLastSignedInUid } from "@/lib/storage/lastSignedInUid";
import {
  getLocalAuthUser,
  shouldUseLocalAuth,
} from "@/services/localAuthService";

export const loadHome = () =>
  import(
    /* webpackChunkName: "authenticated-home" */ "@/features/routine/pages/HomePage"
  );

// React の購読開始を待たずに復元済みのセッションを確認する。
// 前回のログインの記録があれば、照会も待たない。
// ここではコードの取得だけを行い、描画と権限判定は AuthenticatedPage に任せる。
export async function warmHome() {
  if (typeof window === "undefined") return;
  try {
    if (isFirebaseConfigured) {
      if (!getLastSignedInUid()) {
        const auth = getAuthInstance();
        await auth.authStateReady();
        if (!auth.currentUser) return;
      }
    } else if (!shouldUseLocalAuth() || !getLocalAuthUser()?.uid) {
      return;
    }
    await loadHome();
  } catch {
    // 先読みの失敗を保持せず、認証完了後の通常の読み込みに任せる。
  }
}
