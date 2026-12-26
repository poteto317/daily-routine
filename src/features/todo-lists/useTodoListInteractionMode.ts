import { useCallback } from "react";
import type { TodoCategory, TodoListItem } from "./types";
import type { InsertBelowTarget } from "./todoListItemInsertBelow";
import { reorderTodoItemsIfSameSection } from "./todoListItemReorderAction";
import { useTodoListInlineInsert } from "./useTodoListInlineInsert";
import { useTodoListDragAndDrop } from "./useTodoListDragAndDrop";

type UseTodoListInteractionModeParams = {
  listId: string;
  items: TodoListItem[];
  categoryLookup: Map<string, TodoCategory>;
  onAddItem: (
    listId: string,
    title: string,
    insertBelow?: InsertBelowTarget,
  ) => void;
  onReorderItems: (listId: string, fromIndex: number, toIndex: number) => void;
};

export const useTodoListInteractionMode = ({
  listId,
  items,
  categoryLookup,
  onAddItem,
  onReorderItems,
}: UseTodoListInteractionModeParams) => {
  // 表示は常に「未完了→完了済み、カテゴリ別」でソートされ生配列の順序と
  // 乖離するため、生配列の隣接関係に頼るインデント操作は常時無効。
  // インライン挿入は、画面で対象のすぐ下に出る位置を todoListItemInsertBelow.ts で
  // 決めるので使える。
  const sortModeActive = true;

  const inlineInsert = useTodoListInlineInsert({ listId, onAddItem });
  const { closeInlineInsert } = inlineInsert;

  // useTodoListDragAndDropはdnd-kitの汎用ラッパーであり、Todoのカテゴリ・完了状態
  // といったドメイン知識を持たない。「どの並び替えを実際に許可するか」という
  // ポリシー判定はドメイン知識を要するため、それを持つこの層でonReorderItemsを
  // ラップする（判定ロジック自体はtodoListItemReorderAction.tsに切り出し済み。
  // ここでは配線のみ）。インデント/アウトデント・スワイプは、対象アイテムの
  // 「生配列上の直前アイテム」を新しい親とみなす都合上、同一セクション内でも
  // 生配列上で隣接しているとは限らず意図しない再親子付けのリスクが残るため
  // 無効のまま。
  // なお、useTodoListDragAndDropはこのフックが渡したlistId自身をそのまま
  // コールバックへ返すだけなので、コールバック引数のlistIdは常にこの層の
  // listIdと同一。紛らわしい別名を付けず、外側のlistIdを直接使う。
  const handleReorderIfSameSection = useCallback(
    (_listId: string, fromIndex: number, toIndex: number) => {
      reorderTodoItemsIfSameSection({
        items,
        categoryLookup,
        listId,
        fromIndex,
        toIndex,
        onReorderItems,
      });
    },
    [items, categoryLookup, listId, onReorderItems],
  );

  const dnd = useTodoListDragAndDrop({
    items,
    listId,
    onReorderItems: handleReorderIfSameSection,
    onDragStarted: closeInlineInsert,
  });

  const activeItem = items.find((i) => i.id === dnd.activeId) ?? null;

  return {
    sortModeActive,
    inlineInsert,
    dnd,
    activeItem,
  };
};
