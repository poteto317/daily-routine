import { ItemActionIcon } from "@/components/ItemActionIcon";
import workTrackerTexts from "../../locales/ja.json";

type Props = {
  onDelete: () => void;
};

export const WorkTrackerSessionDeleteButton = ({ onDelete }: Props) => {
  return (
    <button
      onClick={onDelete}
      className="sm:ml-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-100 rounded-lg transition-colors shrink-0 self-start"
      aria-label={workTrackerTexts.sessionHistory.deleteAriaLabel}
    >
      <ItemActionIcon action="delete" />
    </button>
  );
};
