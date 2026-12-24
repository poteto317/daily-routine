import { useTodoIndexedDragAndDrop } from "./useTodoIndexedDragAndDrop";
import type { TodoCategory } from "./types";

type UseTodoCategoryDragAndDropParams = {
  categories: TodoCategory[];
  onReorderCategories: (fromIndex: number, toIndex: number) => void;
};

/**
 * カテゴリ管理画面のDnD（ドラッグアンドドロップ）状態とイベントハンドラーを
 * 管理するフック。Todoアイテムの並び替え（useTodoListDragAndDrop.ts）と違い、
 * カテゴリには完了状態・親子ブロックのようなセクション制約がないため、
 * どのカテゴリ同士でも自由に並び替えを許可する（判定ロジックのラップは不要）。
 */
export const useTodoCategoryDragAndDrop = ({
  categories,
  onReorderCategories,
}: UseTodoCategoryDragAndDropParams) => {
  return useTodoIndexedDragAndDrop({
    items: categories,
    onReorder: onReorderCategories,
  });
};
