"use client";

import texts from "./locales/ja.json";

type AppUpdateBannerProps = {
  status: "available" | "failed";
  onUpdate: () => void;
  onDismiss: () => void;
};

/**
 * 新しい版があることを知らせるバナー。
 *
 * ヘッダーを覆うと画面を移動できなくなるため、画面の下に固定する。
 */
export const AppUpdateBanner = ({
  status,
  onUpdate,
  onDismiss,
}: AppUpdateBannerProps) => (
  <div
    role="status"
    className="fixed bottom-0 inset-x-0 z-50 bg-blue-50 dark:bg-blue-100 border-t border-blue-200 dark:border-blue-300 px-4 py-3 shadow-lg"
  >
    <div className="flex items-center gap-3 max-w-3xl mx-auto">
      <p className="flex-1 text-sm text-blue-800 dark:text-blue-900">
        {texts[status]}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="min-h-11 px-2 text-sm text-blue-700 dark:text-blue-800 font-medium underline shrink-0"
      >
        {texts.dismissLabel}
      </button>
      <button
        type="button"
        onClick={onUpdate}
        className="min-h-11 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm text-white font-medium shrink-0"
      >
        {texts.updateLabel}
      </button>
    </div>
  </div>
);
