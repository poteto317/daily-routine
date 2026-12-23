import { AUTO_RELOADED_KEY_PREFIX } from "./constants";

/** 画面を開いてから操作されたか。判定できないブラウザでは、操作済みとして扱う。 */
export const hasUserInteracted = (): boolean =>
  navigator.userActivation?.hasBeenActive ?? true;

/**
 * その版への自動の更新を、このタブで 1 回だけ許す。
 *
 * 更新しても前の版が表示されるときに、再読み込みを繰り返さないため。
 * 記録できなければ許さない。
 */
export const claimAutoReload = (version: string): boolean => {
  const key = `${AUTO_RELOADED_KEY_PREFIX}${version}`;
  try {
    if (sessionStorage.getItem(key) !== null) return false;
    sessionStorage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
};

export const reloadPage = (): void => {
  window.location.reload();
};
