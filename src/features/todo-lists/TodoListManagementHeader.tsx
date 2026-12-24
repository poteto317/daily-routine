"use client";

import { ManagementHeader } from "@/components/ManagementHeader";
import texts from "./locales/ja.json";

type TodoListManagementHeaderProps = {
  showForm: boolean;
  onOpenFormAction: () => void;
};

/**
 * 管理画面のヘッダー（タイトル・説明・追加ボタン）。
 */
export const TodoListManagementHeader = ({
  showForm,
  onOpenFormAction,
}: TodoListManagementHeaderProps) => (
  <ManagementHeader
    title={texts.management.title}
    description={texts.management.description}
    addButton={texts.management.addButton}
    showForm={showForm}
    onOpenForm={onOpenFormAction}
    tone="teal"
  />
);
