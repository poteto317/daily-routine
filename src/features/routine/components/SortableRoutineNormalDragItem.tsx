"use client";

import { SortableRoutineCard } from "./SortableRoutineCard";
import type { Routine } from "@/types/routine";

type Props = {
  routine: Routine;
  onToggleAction: (id: string) => void;
  /** ドラッグ中（いずれかのアイテムがドラッグ中）か否か */
  isDragActive: boolean;
};

/**
 * 通常表示モードのソート可能ルーティンアイテム
 * 左端のドラッグハンドル（⠿）をタップして並び替えを開始し、カード本体のタップで完了トグルを行う
 */
export const SortableRoutineNormalDragItem = ({
  routine,
  onToggleAction,
  isDragActive,
}: Props) => {
  const handleClick = () => {
    // ドラッグ操作後の誤タップを防ぐ
    if (isDragActive) return;
    onToggleAction(routine.id);
  };

  return (
    <SortableRoutineCard
      routine={routine}
      isEditMode={false}
      onClick={handleClick}
    />
  );
};
