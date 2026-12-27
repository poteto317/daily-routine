"use client";

import { useEffect, useId } from "react";
import { useAppVersion } from "@/features/app-update";
import texts from "../locales/ja.json";

const labels = texts.appVersion;

export const AppVersionSection = () => {
  const titleId = useId();
  const { currentVersion, checkStatus, checkForUpdates } = useAppVersion();
  const hasVersion = currentVersion.trim() !== "";
  const checking = checkStatus === "checking";

  useEffect(() => {
    if (hasVersion) void checkForUpdates();
  }, [hasVersion, checkForUpdates]);

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-300 dark:bg-white"
    >
      <h2
        id={titleId}
        className="text-sm font-semibold text-gray-900 dark:text-black"
      >
        {labels.title}
      </h2>
      <code className="mt-1 block select-all! text-xs text-slate-600 wrap-anywhere">
        {hasVersion ? currentVersion : labels.unknown}
      </code>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          role="status"
          className={`text-sm font-medium ${
            checkStatus === "latest"
              ? "text-emerald-700"
              : checkStatus === "error"
                ? "text-red-700"
                : "text-slate-700"
          }`}
        >
          {hasVersion ? labels.status[checkStatus] : labels.unavailable}
        </p>
        <button
          type="button"
          disabled={!hasVersion || checking}
          onClick={() => void checkForUpdates()}
          className="min-h-11 shrink-0 rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
        >
          {labels.check}
        </button>
      </div>
    </section>
  );
};
