import type { MoodType, WorkSession, WorkTemplate } from "@/types/routine";

type SetValue<T> = (value: T) => void;

type PersistWorkSessionParams = {
  workName: string;
  selectedMood: MoodType;
  elapsedTime: number;
  notes: string;
  startTime: Date | null;
};

export const hasWorkNameInput = (workName: string): boolean => {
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

export const saveWorkTrackerSession = (params: {
  workName: string;
  selectedMood: MoodType;
  elapsedTime: number;
  notes: string;
  startTime: Date | null;
  onInvalidWorkName: () => void;
  persistSession: (params: PersistWorkSessionParams) => void;
  refreshSessions: () => WorkSession[];
  refreshTemplates: () => WorkTemplate[];
  setSessions: SetValue<WorkSession[]>;
  setTemplates: SetValue<WorkTemplate[]>;
  resetForm: () => void;
}): boolean => {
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
  confirmDelete: () => boolean;
  removeSession: (sessionId: string) => void;
  refreshSessions: () => WorkSession[];
  setSessions: SetValue<WorkSession[]>;
}): boolean => {
  const {
    sessionId,
    confirmDelete,
    removeSession,
    refreshSessions,
    setSessions,
  } = params;

  if (!confirmDelete()) {
    return false;
  }

  removeSession(sessionId);
  setSessions(refreshSessions());
  return true;
};
