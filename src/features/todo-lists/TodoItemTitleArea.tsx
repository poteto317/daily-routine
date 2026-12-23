"use client";

import { TodoEditingTitleInput } from "./TodoEditingTitleInput";
import { TodoItemTitleButton } from "./TodoItemTitleButton";

type TodoItemTitleAreaProps = {
  itemId: string;
  title: string;
  isCompleted: boolean;
  isEditing: boolean;
  readEditingTitleAction: () => string;
  isDragActive: boolean;
  isSelected: boolean;
  onChangeTitleAction: (v: string) => void;
  onCommitEditAction: () => void;
  onCancelEditAction: () => void;
  onToggleAction: () => void;
  onLongPressAction: () => void;
};

/**
 * Todoアイテムのタイトルエリア。
 * 編集中は TodoEditingTitleInput を、通常時は TodoItemTitleButton を表示する。
 */
export const TodoItemTitleArea = ({
  itemId,
  title,
  isCompleted,
  isEditing,
  readEditingTitleAction,
  isDragActive,
  isSelected,
  onChangeTitleAction,
  onCommitEditAction,
  onCancelEditAction,
  onToggleAction,
  onLongPressAction,
}: TodoItemTitleAreaProps) => {
  if (isEditing) {
    return (
      <TodoEditingTitleInput
        autoFocus
        readTitleAction={readEditingTitleAction}
        onChangeTitleAction={onChangeTitleAction}
        onCommitAction={onCommitEditAction}
        onCancelAction={onCancelEditAction}
        aria-label={`「${title}」のタイトルを編集`}
        data-item-id={itemId}
        className="flex-1 min-w-0 text-sm px-1 py-0.5 border-b-2 border-teal-400 bg-transparent text-gray-800 dark:text-gray-100 focus:outline-none"
      />
    );
  }

  return (
    <TodoItemTitleButton
      title={title}
      isCompleted={isCompleted}
      isDragActive={isDragActive}
      isSelected={isSelected}
      onToggleAction={onToggleAction}
      onLongPressAction={onLongPressAction}
    />
  );
};
