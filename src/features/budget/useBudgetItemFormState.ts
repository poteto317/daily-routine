import { useState } from "react";
import { useNameFormState } from "@/hooks/useNameFormState";

export const useBudgetItemFormState = () => {
  const form = useNameFormState();
  const [amountInput, setAmountInput] = useState("");
  const closeForm = () => {
    form.closeForm();
    setAmountInput("");
  };
  return { ...form, amountInput, setAmountInput, closeForm };
};
