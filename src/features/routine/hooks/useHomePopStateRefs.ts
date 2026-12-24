import type { HomePopStateActions } from "./homePopStateActions";
import { useHomePopStateRefSync } from "./useHomePopStateRefSync";
import { useHomePopStateRefValues } from "./useHomePopStateRefValues";

export const useHomePopStateRefs = ({
  showForm,
  closeFormAction,
  setCurrentPageAction,
}: HomePopStateActions) => {
  const refs = useHomePopStateRefValues({
    showForm,
    closeFormAction,
    setCurrentPageAction,
  });

  useHomePopStateRefSync({
    showForm,
    closeFormAction,
    setCurrentPageAction,
    refs,
  });

  return refs;
};
