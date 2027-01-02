import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_WEEKLY_LOG } from "./storageKeys";
import journalTexts from "../locales/ja.json";
import { deleteWeeklyLog, saveWeeklyLog } from "./weeklyLogStorage";
import { buildWeeklyLogDeletedMessage } from "./weeklyLogTexts";

type SaveWeeklyLogArgs = {
  weekStart: string;
  content: string;
  reloadData: () => void;
  closeForm: () => void;
  saveLog?: (weekStart: string, content: string) => boolean;
  alertFn?: (message?: string) => void;
};

export const saveWeeklyLogAndReload = ({
  weekStart,
  content,
  reloadData,
  closeForm,
  saveLog = saveWeeklyLog,
  alertFn = window.alert,
}: SaveWeeklyLogArgs): boolean => {
  if (content.trim() === "") {
    alertFn(journalTexts.weeklyLog.alertMissingContent);
    return false;
  }

  const saved = saveLog(weekStart, content);
  // 成否にかかわらず読み直し、画面とストレージを食い違わせない
  reloadData();
  if (saved) closeForm();
  return saved;
};

type DeleteWeeklyLogArgs = {
  weekStart: string;
  reloadData: () => void;
  deleteLog?: (weekStart: string) => boolean;
};

export const deleteWeeklyLogAndReload = ({
  weekStart,
  reloadData,
  deleteLog = deleteWeeklyLog,
}: DeleteWeeklyLogArgs): void => {
  deleteWithUndo({
    key: STORAGE_KEY_WEEKLY_LOG,
    message: buildWeeklyLogDeletedMessage(weekStart),
    remove: () => deleteLog(weekStart),
    onRestored: reloadData,
  });
  reloadData();
};
