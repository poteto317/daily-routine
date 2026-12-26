import { useState } from "react";
import type { BudgetCategory } from "@/types/routine";
import { getBudgetCategories } from "./storage";

export const useBudgetCategoriesState = () => {
  const [categories, setCategories] = useState<BudgetCategory[]>(() =>
    getBudgetCategories(),
  );

  return {
    categories,
    refreshCategories: () => setCategories(getBudgetCategories()),
  };
};
