"use client";

import { SortableRoutineCard } from "./SortableRoutineCard";
import type { Routine } from "@/types/routine";
import { SwipeableRoutineItem } from "@/components/SwipeableRoutineItem";
import { RoutineItemActionButtons } from "./RoutineItemActionButtons";

type SortableRoutineEditModeItemProps = {
  routine: Routine;
  onEditAction: () => void;
  onDeleteAction: () => void;
  onSwipeAction: () => void;
  swipeActionType: "delete" | "edit";
};

export const SortableRoutineEditModeItem = ({
  routine,
  onEditAction,
  onDeleteAction,
  onSwipeAction,
  swipeActionType,
}: SortableRoutineEditModeItemProps) => {
  return (
    <SwipeableRoutineItem
      onSwipeAction={onSwipeAction}
      swipeActionType={swipeActionType}
      isEditMode={true}
    >
      <SortableRoutineCard routine={routine} isEditMode>
        <RoutineItemActionButtons
          onEditAction={onEditAction}
          onDeleteAction={onDeleteAction}
        />
      </SortableRoutineCard>
    </SwipeableRoutineItem>
  );
};
