import { useEffect } from "react";
import type {
  HomePopStateActions,
  HomePopStateCallbackRefs,
} from "./homePopStateActions";
import { syncHomePopStateRefs } from "./homePopStateActions";

export const useHomePopStateRefSync = ({
  showForm,
  closeFormAction,
  setCurrentPageAction,
  refs,
}: HomePopStateActions & { refs: HomePopStateCallbackRefs }) => {
  useEffect(() => {
    syncHomePopStateRefs({
      showForm,
      closeFormAction,
      setCurrentPageAction,
      refs,
    });
  }, [showForm, closeFormAction, setCurrentPageAction, refs]);
};
