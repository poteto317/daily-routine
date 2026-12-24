import { useRef } from "react";
import type { HomePopStateActions } from "./homePopStateActions";

export const useHomePopStateRefValues = ({
  showForm,
  closeFormAction,
  setCurrentPageAction,
}: HomePopStateActions) => {
  const showFormRef = useRef(showForm);
  const closeFormActionRef = useRef(closeFormAction);
  const setCurrentPageActionRef = useRef(setCurrentPageAction);

  return {
    closeFormActionRef,
    setCurrentPageActionRef,
    showFormRef,
  };
};
