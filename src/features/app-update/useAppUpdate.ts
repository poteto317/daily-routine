"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshDocumentCache } from "./documentCache";
import { reloadPage } from "./pageReload";
import type {
  AppUpdateStatus,
  VersionCheckResult,
  VersionCheckStatus,
} from "./types";
import { checkAppVersion } from "./checkAppVersion";
import { startVersionCheckSchedule } from "./versionCheckSchedule";

type AppUpdate = {
  status: AppUpdateStatus;
  checkStatus: VersionCheckStatus;
  checkForUpdates: () => Promise<void>;
  update: () => Promise<void>;
  dismiss: () => void;
};

/**
 * 公開中の版が表示中の版と違うかを調べ、更新の手段を渡す。
 *
 * 起動後に未操作のまま自動確認したときだけ、利用者の操作を待たずに更新する。
 *
 * @param currentVersion 表示中の HTML を作ったビルドの ID。空なら調べない
 */
export const useAppUpdate = (currentVersion: string): AppUpdate => {
  const [previousVersion, setPreviousVersion] = useState(currentVersion);
  const [status, setStatus] = useState<AppUpdateStatus>("idle");
  const [result, setResult] = useState<VersionCheckResult | "unchecked">(
    "unchecked",
  );
  const [checking, setChecking] = useState(false);
  const pendingRef = useRef<{ type: "check" | "update" } | null>(null);

  // 非表示中など、新しい版の確認をすぐに始められない場合も先に表示を戻す。
  if (previousVersion !== currentVersion) {
    setPreviousVersion(currentVersion);
    setStatus("idle");
    setResult("unchecked");
    setChecking(false);
  }

  const check = useCallback(
    async (mode: "automatic" | "manual") => {
      if (!currentVersion.trim() || pendingRef.current) return;
      // 自動確認と設定からの確認で同じ処理を共有し、古い応答で新しい確認を解除しない。
      const request = { type: "check" } as const;
      pendingRef.current = request;
      const isStale = () => pendingRef.current !== request;
      setChecking(true);
      try {
        const next = await checkAppVersion(currentVersion, mode, isStale);
        if (isStale() || next === null) return;
        setResult(next);
        if (next !== "error")
          setStatus(next === "latest" ? "idle" : "available");
      } finally {
        if (!isStale()) {
          pendingRef.current = null;
          setChecking(false);
        }
      }
    },
    [currentVersion],
  );

  const checkForUpdates = useCallback(() => check("manual"), [check]);

  useEffect(() => {
    if (!currentVersion.trim()) return;
    const stopSchedule = startVersionCheckSchedule(() => check("automatic"));

    return () => {
      pendingRef.current = null;
      stopSchedule();
    };
  }, [currentVersion, check]);

  const update = useCallback(async () => {
    if (pendingRef.current?.type === "update") return;
    const request = { type: "update" } as const;
    pendingRef.current = request;
    setChecking(false);
    setStatus("updating");

    const isRefreshed = await refreshDocumentCache();
    if (pendingRef.current !== request) return;
    if (isRefreshed) {
      reloadPage();
      return;
    }
    pendingRef.current = null;
    setStatus("failed");
  }, []);

  const dismiss = useCallback(() => {
    if (pendingRef.current?.type === "update") return;
    pendingRef.current = null;
    setChecking(false);
    setStatus("idle");
  }, []);

  return {
    status,
    checkStatus: checking ? "checking" : result,
    checkForUpdates,
    update,
    dismiss,
  };
};
