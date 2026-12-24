import { useCallback } from "react";
import { useTodoIndexedDragAndDrop } from "./useTodoIndexedDragAndDrop";
import type { TodoListItem } from "./types";

type UseTodoListDragAndDropParams = {
  items: TodoListItem[];
  listId: string;
  onReorderItems: (listId: string, fromIndex: number, toIndex: number) => void;
  /** ドラッグ開始時に呼ばれるコールバック（例: インライン挿入フォームを閉じる） */
  onDragStarted?: () => void;
  /** true のとき DnD を完全に無効化する（ソートビュー中など表示順と data 順が乖離している場合に使用） */
  disabled?: boolean;
};

/**
 * TodoリストのDnD（ドラッグアンドドロップ）状態とイベントハンドラーを管理するフック。
 * - アクティブなドラッグアイテムの追跡
 * - dnd-kit センサーの設定
 * - dragStart / dragEnd / dragCancel ハンドラー
 */
export const useTodoListDragAndDrop = ({
  items,
  listId,
  onReorderItems,
  onDragStarted,
  disabled = false,
}: UseTodoListDragAndDropParams) => {
  const onReorder = useCallback(
    (from: number, to: number) => onReorderItems(listId, from, to),
    [listId, onReorderItems],
  );
  return useTodoIndexedDragAndDrop({
    items,
    onReorder,
    onDragStarted,
    disabled,
  });
};
