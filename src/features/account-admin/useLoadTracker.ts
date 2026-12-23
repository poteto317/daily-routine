import { useCallback, useRef } from "react";

/**
 * 重なった読み込みのうち、最後に始めたものと、一度でも取得できたかを覚える。
 * 読み込みを始めるたびに startLoad を呼ぶ。
 */
export const useLoadTracker = () => {
  const latestLoadRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const startLoad = useCallback(() => {
    latestLoadRef.current += 1;
    const loadNumber = latestLoadRef.current;
    return {
      hasLoaded: () => hasLoadedRef.current,
      markLoaded: () => {
        hasLoadedRef.current = true;
      },
      isLatest: () => latestLoadRef.current === loadNumber,
    };
  }, []);

  return { startLoad };
};
