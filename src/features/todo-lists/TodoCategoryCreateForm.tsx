"use client";

import { TodoCreateForm } from "./TodoCreateForm";
import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import type { TodoItemBgColorValue } from "./todoItemBgColor";
import { TodoItemColorSwatches } from "./TodoItemColorSwatches";
import texts from "./locales/ja.json";

type Props = {
  inputRef: React.RefObject<HTMLInputElement | null>;
  nameInput: string;
  colorInput: TodoItemBgColorValue | undefined;
  onChangeNameAction: (value: string) => void;
  onChangeColorAction: (color: TodoItemBgColorValue | undefined) => void;
  onCreateAction: () => void;
  onCancelAction: () => void;
};

/** 新規カテゴリ作成フォーム（名前入力 + 色選択 + 作成/キャンセルボタン）。 */
export const TodoCategoryCreateForm = ({
  inputRef,
  nameInput,
  colorInput,
  onChangeNameAction,
  onChangeColorAction,
  onCreateAction,
  onCancelAction,
}: Props) => {
  // 空判定はハンドラ側と同じ正規化ヘルパーに委ね、判定方法が分岐しないようにする
  const canSubmit = normalizeCategoryName(nameInput) !== null;
  return (
    <TodoCreateForm
      inputRef={inputRef}
      value={nameInput}
      onChange={onChangeNameAction}
      onCreateAction={onCreateAction}
      onCancelAction={onCancelAction}
      canSubmit={canSubmit}
      labels={texts.categoryManagement}
      placeholder={texts.categoryManagement.namePlaceholder}
    >
      <p className="text-xs text-gray-400 dark:text-gray-300 mb-1.5">
        {texts.categoryManagement.colorLabel}
      </p>
      <TodoItemColorSwatches
        selectedColor={colorInput}
        onSelectAction={onChangeColorAction}
        className="flex flex-wrap gap-1.5 mb-3"
      />
    </TodoCreateForm>
  );
};
