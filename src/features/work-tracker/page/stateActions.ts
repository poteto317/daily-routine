import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_WORK_SESSIONS } from "../storageKeys";
import type { PersistWorkSessionParams } from "./sessionPersistence";
import type { WorkSession, WorkTemplate } from "@/types/routine";

type SetValue<T> = (value: T) => void;

const hasWorkNameInput = (workName: string): boolean => {
  return workName.trim().length > 0;
};

export const stopWorkTrackerTimer = (params: {
  setIsRunning: SetValue<boolean>;
  setShowInputForm: SetValue<boolean>;
}): void => {
  const { setIsRunning, setShowInputForm } = params;

  setIsRunning(false);
  setShowInputForm(true);
};

export const saveWorkTrackerSession = (
  params: PersistWorkSessionParams & {
    onInvalidWorkName: () => void;
    persistSession: (params: PersistWorkSessionParams) => void;
    refreshSessions: () => WorkSession[];
    refreshTemplates: () => WorkTemplate[];
    setSessions: SetValue<WorkSession[]>;
    setTemplates: SetValue<WorkTemplate[]>;
    resetForm: () => void;
  },
): boolean => {
  const {
    workName,
    selectedMood,
    elapsedTime,
    notes,
    startTime,
    onInvalidWorkName,
    persistSession,
    refreshSessions,
    refreshTemplates,
    setSessions,
    setTemplates,
    resetForm,
  } = params;

  if (!hasWorkNameInput(workName)) {
    onInvalidWorkName();
    return false;
  }

  persistSession({
    workName,
    selectedMood,
    elapsedTime,
    notes,
    startTime,
  });
  setSessions(refreshSessions());
  setTemplates(refreshTemplates());
  resetForm();

  return true;
};

export const deleteTrackedSession = (params: {
  sessionId: string;
  message: string;
  removeSession: (sessionId: string) => void;
  refreshSessions: () => WorkSession[];
  setSessions: SetValue<WorkSession[]>;
}): void => {
  const { sessionId, message, removeSession, refreshSessions, setSessions } =
    params;

  const reload = () => setSessions(refreshSessions());

  deleteWithUndo({
    key: STORAGE_KEY_WORK_SESSIONS,
    message,
    remove: () => removeSession(sessionId),
    onRestored: reload,
  });
  reload();
};
