"use client";

import { ManagementHeader } from "@/components/ManagementHeader";
import texts from "./locales/ja.json";

type TodoCategoryManagementHeaderProps = {
  showForm: boolean;
  onOpenFormAction: () => void;
};

/**
 * カテゴリ管理画面のヘッダー（タイトル・説明・追加ボタン）。
 */
export const TodoCategoryManagementHeader = ({
  showForm,
  onOpenFormAction,
}: TodoCategoryManagementHeaderProps) => (
  <ManagementHeader
    title={texts.categoryManagement.title}
    description={texts.categoryManagement.description}
    addButton={texts.categoryManagement.addButton}
    showForm={showForm}
    onOpenForm={onOpenFormAction}
    tone="teal"
  />
);
