"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshDocumentCache } from "./documentCache";
import { claimAutoReload, hasUserInteracted, reloadPage } from "./pageReload";
import type { AppUpdateStatus } from "./types";
import { fetchLatestVersion } from "./versionApi";
import { startVersionCheckSchedule } from "./versionCheckSchedule";

type AppUpdate = {
  status: AppUpdateStatus;
  update: () => Promise<void>;
  dismiss: () => void;
};

/**
 * 公開中の版が表示中の版と違うかを調べ、更新の手段を渡す。
 *
 * 操作前なら失うものが無いので自動で更新し、操作後は利用者が押すまで待つ。
 *
 * @param currentVersion 表示中の HTML を作ったビルドの ID。空なら調べない
 */
export const useAppUpdate = (currentVersion: string): AppUpdate => {
  const [status, setStatus] = useState<AppUpdateStatus>("idle");
  const isMountedRef = useRef(false);
  const isUpdatingRef = useRef(false);
  /** 知らせのボタンを押した回数。押す前に始めた確認の結果を捨てるために使う */
  const actionCountRef = useRef(0);

  useEffect(() => {
    if (!currentVersion) return;

    isMountedRef.current = true;
    let isActive = true;

    const check = async () => {
      if (isUpdatingRef.current) return;
      const actionCount = actionCountRef.current;
      const isStale = () => !isActive || actionCount !== actionCountRef.current;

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

    const stopSchedule = startVersionCheckSchedule(check);

    return () => {
      isMountedRef.current = false;
      isActive = false;
      stopSchedule();
    };
  }, [currentVersion]);

  const update = useCallback(async () => {
    if (isUpdatingRef.current) return;
    isUpdatingRef.current = true;
    actionCountRef.current += 1;
    setStatus("updating");

    const isRefreshed = await refreshDocumentCache();
    if (!isMountedRef.current) return;
    if (isRefreshed) {
      reloadPage();
      return;
    }
    isUpdatingRef.current = false;
    setStatus("failed");
  }, []);

  const dismiss = useCallback(() => {
    actionCountRef.current += 1;
    setStatus("idle");
  }, []);

  return { status, update, dismiss };
};
