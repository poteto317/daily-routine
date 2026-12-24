"use client";

import type { TodoCategory } from "./types";
import { TodoCategorySwatches } from "./TodoCategorySwatches";
import { TodoItemPickerSection } from "./TodoItemPickerSection";
import texts from "./locales/ja.json";

type Props = {
  categories: TodoCategory[];
  selectedCategoryId: string | undefined;
  onSelect: (categoryId: string | undefined) => void;
};

/** アクションメニュー内のカテゴリセクション（ラベル + スウォッチ） */
export const TodoItemActionMenuCategorySection = ({
  categories,
  selectedCategoryId,
  onSelect,
}: Props) => (
  <TodoItemPickerSection label={texts.list.categoryPickerLabel}>
    <TodoCategorySwatches
      categories={categories}
      selectedCategoryId={selectedCategoryId}
      className="flex flex-wrap gap-1.5"
      onSelectAction={onSelect}
    />
  </TodoItemPickerSection>
);
