"use client";

import {
  useRoutineItemActions,
  type RoutineItemProps,
} from "./useRoutineItemActions";
import { SortableRoutineEditModeItem } from "./SortableRoutineEditModeItem";

type SortableRoutineItemProps = Omit<RoutineItemProps, "isEditMode">;

/**
 * 編集モードのソート可能なルーティンアイテムコンポーネント
 * dnd-kitを使用したドラッグ&ドロップによる並び替えと、スワイプ・編集・削除をサポート
 * （通常モードは SortableRoutineNormalDragItem）
 * @param {Object} props - コンポーネントのprops
 * @param {Routine} props.routine - 表示するルーティン
 * @param {Function} props.onToggle - 完了状態トグルコールバック
 * @param {Function} props.onEdit - 編集ボタンクリックコールバック
 * @param {Function} props.onDelete - 削除ボタンクリックコールバック
 * @returns {JSX.Element}
 */
export const SortableRoutineItem = (props: SortableRoutineItemProps) => {
  const { routine } = props;
  const { swipeAction, handleEditClick, handleDeleteClick, onSwipeAction } =
    useRoutineItemActions(props);

  return (
    <SortableRoutineEditModeItem
      routine={routine}
      onEditAction={handleEditClick}
      onDeleteAction={handleDeleteClick}
      onSwipeAction={onSwipeAction}
      swipeActionType={swipeAction}
    />
  );
};
