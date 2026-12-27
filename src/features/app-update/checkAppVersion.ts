import { refreshDocumentCache } from "./documentCache";
import { claimAutoReload, hasUserInteracted, reloadPage } from "./pageReload";
import type { VersionCheckResult } from "./types";
import { fetchLatestVersion } from "./versionApi";

/** 設定からの確認では、版が違っても自動で画面を再読み込みしない。 */
export const checkAppVersion = async (
  currentVersion: string,
  mode: "automatic" | "manual",
  isStale: () => boolean,
): Promise<VersionCheckResult | null> => {
  const latestVersion = await fetchLatestVersion();
  if (isStale()) return null;
  if (latestVersion === null) return "error";
  if (latestVersion === currentVersion) return "latest";

  if (
    mode === "automatic" &&
    !hasUserInteracted() &&
    claimAutoReload(latestVersion)
  ) {
    const isRefreshed = await refreshDocumentCache();
    if (isStale()) return null;
    // 取り直している間に操作されていれば、入力を消さないよう知らせに切り替える
    if (isRefreshed && !hasUserInteracted()) {
      reloadPage();
      return null;
    }
  }
  return "available";
};
