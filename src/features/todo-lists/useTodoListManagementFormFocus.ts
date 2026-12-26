import { type RefObject, useEffect } from "react";

type UseTodoListManagementFormFocusParams = {
  inputRef: RefObject<HTMLInputElement | null>;
  showForm: boolean;
};

export const useTodoListManagementFormFocus = ({
  inputRef,
  showForm,
}: UseTodoListManagementFormFocusParams) => {
  useEffect(() => {
    if (!showForm) return;
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [inputRef, showForm]);
};
