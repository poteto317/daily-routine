import { ItemActionIcon } from "@/components/ItemActionIcon";
import { ROUTINE_ITEM_ACTION_BUTTONS_TEXT } from "./routineItemPresentation";

type RoutineItemActionButtonsProps = {
  onEditAction: () => void;
  onDeleteAction: () => void;
};

export const RoutineItemActionButtons = ({
  onEditAction,
  onDeleteAction,
}: RoutineItemActionButtonsProps) => {
  return (
    <div
      className="flex items-center gap-2"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        onClick={onEditAction}
        className="p-2 text-blue-600 dark:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-100 rounded transition-colors"
        aria-label={ROUTINE_ITEM_ACTION_BUTTONS_TEXT.editAriaLabel}
      >
        <ItemActionIcon action="edit" />
      </button>
      <button
        onClick={onDeleteAction}
        className="p-2 text-red-600 dark:text-red-700 hover:bg-red-50 dark:hover:bg-red-100 rounded transition-colors"
        aria-label={ROUTINE_ITEM_ACTION_BUTTONS_TEXT.deleteAriaLabel}
      >
        <ItemActionIcon action="delete" />
      </button>
    </div>
  );
};
