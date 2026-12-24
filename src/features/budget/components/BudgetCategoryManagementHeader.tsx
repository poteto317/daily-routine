"use client";

import { ManagementHeader } from "@/components/ManagementHeader";
import texts from "../locales/ja.json";

type BudgetCategoryManagementHeaderProps = {
  showForm: boolean;
  onOpenForm: () => void;
};

/** カテゴリ管理画面のヘッダー（タイトル・説明・追加ボタン）。 */
export const BudgetCategoryManagementHeader = ({
  showForm,
  onOpenForm,
}: BudgetCategoryManagementHeaderProps) => (
  <ManagementHeader
    title={texts.categoryManagement.title}
    description={texts.categoryManagement.description}
    addButton={texts.categoryManagement.addButton}
    showForm={showForm}
    onOpenForm={onOpenForm}
    tone="blue"
  />
);
