import { useLayoutEffect, useRef, type RefObject } from "react";
import { WEATHER_REFRESH_TEXT } from "../texts";
import type { WeatherRefreshStatus } from "./types";

interface WeatherRefreshBannerProps {
  status: Exclude<WeatherRefreshStatus, "idle">;
  onRefresh: () => void;
  /** 帯が消えるとき、中のボタンにあったフォーカスを移す先 */
  focusFallbackRef: RefObject<HTMLElement | null>;
}

/** 前回の予報を表示していることの知らせ。読み上げは、常に置いてある別の領域で行う */
export const WeatherRefreshBanner = ({
  status,
  onRefresh,
  focusFallbackRef,
}: WeatherRefreshBannerProps) => {
  const bannerRef = useRef<HTMLDivElement>(null);
  const isRefreshing = status === "refreshing";

  // 後始末は帯が DOM から外れる前に動くので、フォーカスがまだ中にあるかが分かる
  useLayoutEffect(() => {
    const banner = bannerRef.current;
    const fallback = focusFallbackRef.current;
    return () => {
      if (banner?.contains(document.activeElement)) fallback?.focus();
    };
  }, [focusFallbackRef]);

  return (
    <div
      ref={bannerRef}
      className="mb-4 p-3 bg-blue-50 dark:bg-blue-100 border border-blue-300 rounded-lg flex items-center justify-between"
    >
      <p
        aria-hidden="true"
        className="text-sm text-blue-800 dark:text-blue-900"
      >
        {WEATHER_REFRESH_TEXT[status]}
      </p>
      <button
        type="button"
        aria-disabled={isRefreshing}
        onClick={isRefreshing ? undefined : onRefresh}
        className="ml-4 shrink-0 text-sm font-medium underline text-blue-700 dark:text-blue-800 aria-disabled:opacity-60 aria-disabled:cursor-not-allowed"
      >
        {WEATHER_REFRESH_TEXT.action}
      </button>
    </div>
  );
};
