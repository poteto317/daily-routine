"use client";

import { useRef } from "react";
import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";
import type { TodoCategory } from "./types";
import type { TodoItemBgColorValue } from "./todoItemBgColor";
import { getTodoItemBgClass } from "./todoItemBgColor";
import { TodoItemColorSwatches } from "./TodoItemColorSwatches";
import { TodoManagementRow } from "./TodoManagementRow";
import texts from "./locales/ja.json";

export type TodoCategoryManagementItemProps = {
  category: TodoCategory;
  editingCategoryId: string | null;
  editingCategoryNameValue: string;
  onChangeNameValueAction: (value: string) => void;
  onCommitEditAction: () => void;
  onCancelEditAction: () => void;
  onStartEditAction: (categoryId: string, name: string) => void;
  colorEditingCategoryId: string | null;
  onToggleColorPickerAction: (categoryId: string) => void;
  onCloseColorPickerAction: () => void;
  onUpdateColorAction: (
    categoryId: string,
    color: TodoItemBgColorValue | undefined,
  ) => void;
  onDeleteAction: (category: TodoCategory) => void;
};

/** 管理画面の個別カテゴリ行（名前表示/編集・色編集・編集/削除ボタン）。 */
export const TodoCategoryManagementItem = ({
  category,
  editingCategoryId,
  editingCategoryNameValue,
  onChangeNameValueAction,
  onCommitEditAction,
  onCancelEditAction,
  onStartEditAction,
  colorEditingCategoryId,
  onToggleColorPickerAction,
  onCloseColorPickerAction,
  onUpdateColorAction,
  onDeleteAction,
}: TodoCategoryManagementItemProps) => {
  const isEditing = editingCategoryId === category.id;
  const isColorEditing = colorEditingCategoryId === category.id;
  const suppressNextBlurCommitRef = useRef(false);
  return (
    <TodoManagementRow
      id={category.id}
      name={category.name}
      isEditing={isEditing}
      onEdit={() => onStartEditAction(category.id, category.name)}
      onDelete={() => onDeleteAction(category)}
      controls={
        <div className="relative" data-color-picker>
          <button
            type="button"
            onClick={() => onToggleColorPickerAction(category.id)}
            className={`w-5 h-5 rounded-full border-2 border-gray-300 dark:border-gray-500 ${getTodoItemBgClass(category.color)}`}
            aria-label={`${category.name} の${texts.categoryManagement.colorLabel}を変更`}
            aria-expanded={isColorEditing}
          />
          {isColorEditing && (
            <div className="absolute top-full right-0 mt-1 p-2 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-500 rounded-lg shadow-lg z-10 flex gap-1.5">
              <TodoItemColorSwatches
                selectedColor={category.color}
                onSelectAction={(value) => {
                  onUpdateColorAction(category.id, value);
                  onCloseColorPickerAction();
                }}
              />
            </div>
          )}
        </div>
      }
    >
      {isEditing ? (
        <input
          type="text"
          autoFocus
          value={editingCategoryNameValue}
          onChange={(e) => onChangeNameValueAction(e.target.value)}
          onBlur={() => {
            if (suppressNextBlurCommitRef.current) {
              suppressNextBlurCommitRef.current = false;
              return;
            }
            onCommitEditAction();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !isImeComposingKeyDown(e)) {
              suppressNextBlurCommitRef.current = true;
              onCommitEditAction();
            }
            if (e.key === "Escape") {
              suppressNextBlurCommitRef.current = true;
              onCancelEditAction();
            }
          }}
          className="flex-1 min-w-0 text-sm px-2 py-0.5 border-b-2 border-teal-400 bg-transparent text-gray-800 dark:text-gray-900 focus:outline-none"
        />
      ) : (
        <span className="text-sm font-medium min-w-0 break-words text-gray-700 dark:text-gray-700">
          🏷️ {category.name}
        </span>
      )}
    </TodoManagementRow>
  );
};
