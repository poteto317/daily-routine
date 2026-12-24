import { useState } from "react";
import type { BudgetExpenseItemKind } from "@/types/routine";
import { useBudgetItemFormState } from "./useBudgetItemFormState";

export const useBudgetExpenseItemManagementFormState = () => {
  const form = useBudgetItemFormState();
  const [kindInput, setKindInput] = useState<BudgetExpenseItemKind>("fixed");
  const openForm = (initialKind: BudgetExpenseItemKind) => {
    setKindInput(initialKind);
    form.openForm();
  };
  return { ...form, kindInput, setKindInput, openForm };
};
