import { useEffect } from "react";
import {
  resolvePageFromHistoryState,
  saveCurrentPage,
} from "./pageStatePersistence";
import { handleHomePopState } from "./homePopStateActions";
import type { HomePopStateCallbackRefs } from "./homePopStateActions";

export const useHomePopStateListener = (refs: HomePopStateCallbackRefs) => {
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      handleHomePopState({
        state: event.state,
        refs,
        resolvePageFromHistoryState,
        saveCurrentPage,
      });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [refs]);
};
