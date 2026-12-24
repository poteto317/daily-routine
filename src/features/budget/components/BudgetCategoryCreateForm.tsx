"use client";

import { BudgetNameForm, type BudgetNameFormProps } from "./BudgetNameForm";
import texts from "../locales/ja.json";

export const BudgetCategoryCreateForm = (props: BudgetNameFormProps) => (
  <BudgetNameForm {...props} labels={texts.categoryManagement} />
);
