import type { HomePopStateActions } from "./homePopStateActions";
import { useHomePopStateListener } from "./useHomePopStateListener";
import { useHomePopStateRefs } from "./useHomePopStateRefs";

export const useHomePopState = ({
  showForm,
  closeFormAction,
  setCurrentPageAction,
}: HomePopStateActions) => {
  const refs = useHomePopStateRefs({
    showForm,
    closeFormAction,
    setCurrentPageAction,
  });

  useHomePopStateListener(refs);
};
