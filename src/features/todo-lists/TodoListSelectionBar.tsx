"use client";

import { TodoListCommandBar } from "./TodoListCommandBar";
import texts from "./locales/ja.json";

type TodoListSelectionBarProps = {
  selectedCount: number;
  onCutAction: () => void;
  onClearSelectionAction: () => void;
};

/**
 * 選択中アイテムのアクションバー。
 * 選択件数・切り取り・選択解除を担当する。
 */
export const TodoListSelectionBar = ({
  selectedCount,
  onCutAction,
  onClearSelectionAction,
}: TodoListSelectionBarProps) => (
  <TodoListCommandBar
    tone="teal"
    message={texts.list.selectedCount.replace("{count}", String(selectedCount))}
    clearLabel={texts.list.clearSelectionButton}
    actionLabel={`✂️ ${texts.list.cutButton}`}
    onClear={onClearSelectionAction}
    onAction={onCutAction}
  />
);
