import { refreshDocumentCache } from "./documentCache";
import { claimAutoReload, hasUserInteracted, reloadPage } from "./pageReload";
import { fetchLatestVersion } from "./versionApi";

/** 確認中に購読が終了したり、利用者が通知を操作したりしたら結果を捨てる。 */
export const checkAppVersion = async (
  currentVersion: string,
  isStale: () => boolean,
  setStatus: (status: "idle" | "available") => void,
): Promise<void> => {
  const latestVersion = await fetchLatestVersion();
  if (isStale() || latestVersion === null) return;
  if (latestVersion === currentVersion) {
    setStatus("idle");
    return;
  }

  if (!hasUserInteracted() && claimAutoReload(latestVersion)) {
    const isRefreshed = await refreshDocumentCache();
    if (isStale()) return;
    // 取り直している間に操作されていれば、入力を消さないよう知らせに切り替える
    if (isRefreshed && !hasUserInteracted()) {
      reloadPage();
      return;
    }
  }
  setStatus("available");
};
