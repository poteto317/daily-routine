import type { SaveSessionParams } from "./workTrackerSessionParams";
import { useCallback } from "react";
import {
  createWorkTrackerCancelSessionHookHandler,
  createWorkTrackerDeleteSessionHookHandler,
  createWorkTrackerSaveSessionHookHandler,
} from "./workTrackerHookActions";
import { createWorkTrackerSessionCommandActionsResult } from "./workTrackerSessionCommandActionsResult";

export const useWorkTrackerSessionCommandActions = ({
  elapsedTime,
  getStartTime,
  notes,
  resetForm,
  selectedMood,
  setSessions,
  setTemplates,
  workName,
}: SaveSessionParams) => {
  const handleSaveSession = useCallback(() => {
    createWorkTrackerSaveSessionHookHandler({
      workName,
      selectedMood,
      elapsedTime,
      notes,
      getStartTime,
      setSessions,
      setTemplates,
      resetForm,
    })();
  }, [
    elapsedTime,
    getStartTime,
    notes,
    resetForm,
    selectedMood,
    setSessions,
    setTemplates,
    workName,
  ]);

  const handleCancelSession = useCallback(() => {
    createWorkTrackerCancelSessionHookHandler(resetForm)();
  }, [resetForm]);

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      createWorkTrackerDeleteSessionHookHandler({
        setSessions,
      })(sessionId);
    },
    [setSessions],
  );

  return createWorkTrackerSessionCommandActionsResult({
    handleCancelSession,
    handleDeleteSession,
    handleSaveSession,
  });
};
