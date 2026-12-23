import { withTimeout } from "@/lib/withTimeout";
import { DOCUMENT_CACHE_NAME } from "@/service-worker/custom-sw/warmDocumentCache";
import { APP_UPDATE_TIMEOUT_MS } from "./constants";

const saveDocument = async (response: Response): Promise<void> => {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(DOCUMENT_CACHE_NAME);
    await cache.put("/", response);
  } catch {
    // 保存できなくても、再読み込みのときに通信で新しい版を取得できる
  }
};

/**
 * トップページを取り直し、Service Worker が使うキャッシュへ入れる。
 *
 * Service Worker は、応答が 3 秒以内に始まらないとキャッシュの HTML を返す。
 * 先に入れ替えておかないと、遅い回線では再読み込みしても前の版のままになる。
 *
 * @returns 取り直せたか。false のときに再読み込みすると、画面の内容だけを失う
 */
export const refreshDocumentCache = async (): Promise<boolean> => {
  try {
    return await withTimeout(
      async (signal) => {
        const response = await fetch("/", { cache: "no-store", signal });
        if (!response.ok) return false;
        const copy = response.clone();
        // 途中で切れた HTML を保存しないよう、最後まで届いたことを先に確かめる
        await response.text();
        signal.throwIfAborted();
        await saveDocument(copy);
        return true;
      },
      APP_UPDATE_TIMEOUT_MS,
      "Document refresh timed out",
    );
  } catch {
    return false;
  }
};
