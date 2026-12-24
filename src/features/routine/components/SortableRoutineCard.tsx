import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Routine } from "@/types/routine";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { getRoutineItemCardClassName } from "./routineItemModel";
import { RoutineCardContent } from "./RoutineCardContent";

type Props = { routine: Routine } & (
  | { isEditMode: true; children: ReactNode; onClick?: never }
  | { isEditMode: false; onClick: () => void; children?: never }
);

export const SortableRoutineCard = ({
  routine,
  isEditMode,
  onClick,
  children,
}: Props) => {
  const nowMinute = useCurrentMinute();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: routine.id });
  const dragOpacity = isEditMode ? 0.5 : 0.3;
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? dragOpacity : 1,
        touchAction: "pan-y",
      }}
      onClick={onClick}
      className={getRoutineItemCardClassName({
        routine,
        isEditMode,
        isDraggable: isEditMode,
        isDragging,
        nowMinute,
      })}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        style={{ touchAction: "none" }}
        className="shrink-0 cursor-grab active:cursor-grabbing text-gray-300 dark:text-gray-500 hover:text-gray-400 dark:hover:text-gray-400 select-none"
        aria-label="並び替え"
        // 編集時は親のスワイプ開始だけを抑える。PointerSensor の pointerdown は止めない。
        onTouchStartCapture={
          isEditMode ? (e) => e.stopPropagation() : undefined
        }
        onMouseDownCapture={isEditMode ? (e) => e.stopPropagation() : undefined}
        onClick={isEditMode ? undefined : (e) => e.stopPropagation()}
      >
        ⠿
      </button>
      <RoutineCardContent routine={routine} showDuration />
      {children}
    </div>
  );
};
