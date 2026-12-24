import { useSwipeActionSetting } from "@/features/settings/state/useSwipeActionSetting";
import type { Routine } from "@/types/routine";
import {
  createRoutineItemHandlers,
  type RoutineItemCallbacks,
} from "./routineItemModel";

export type RoutineItemProps = RoutineItemCallbacks & {
  routine: Routine;
  isEditMode?: boolean;
};

export const useRoutineItemActions = (props: RoutineItemProps) => {
  const { routine, isEditMode = true } = props;
  const swipeAction = useSwipeActionSetting();
  const { handleSwipeAction, ...handlers } = createRoutineItemHandlers(
    routine,
    props,
    isEditMode,
  );
  return {
    ...handlers,
    swipeAction,
    isEditMode,
    onSwipeAction: () => handleSwipeAction(routine),
  };
};
