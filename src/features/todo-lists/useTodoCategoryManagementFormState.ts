import { useState } from "react";
import { useNameFormState } from "@/hooks/useNameFormState";
import type { TodoItemBgColorValue } from "./todoItemBgColor";

export const useTodoCategoryManagementFormState = () => {
  const form = useNameFormState();
  const [colorInput, setColorInput] = useState<TodoItemBgColorValue>();
  const closeForm = () => {
    form.closeForm();
    setColorInput(undefined);
  };
  return { ...form, colorInput, setColorInput, closeForm };
};
