import type {
  ResetFormParams,
  SaveSessionParams,
} from "./workTrackerSessionParams";
import { createWorkTrackerSessionActionsResult } from "./workTrackerSessionActionsResult";
import { useWorkTrackerSessionCommandActions } from "./useWorkTrackerSessionCommandActions";
import { useWorkTrackerSessionResetAction } from "./useWorkTrackerSessionResetAction";

export const useWorkTrackerSessionActions = ({
  clearStartTime,
  elapsedTime,
  getStartTime,
  notes,
  selectedMood,
  setElapsedTime,
  setNotes,
  setSelectedMood,
  setSelectedTemplate,
  setSessions,
  setShowInputForm,
  setShowTemplateDropdown,
  setTemplates,
  setWorkName,
  workName,
}: ResetFormParams & Omit<SaveSessionParams, "resetForm">) => {
  const resetForm = useWorkTrackerSessionResetAction({
    clearStartTime,
    setElapsedTime,
    setNotes,
    setSelectedMood,
    setSelectedTemplate,
    setShowInputForm,
    setShowTemplateDropdown,
    setWorkName,
  });
  const { handleCancelSession, handleDeleteSession, handleSaveSession } =
    useWorkTrackerSessionCommandActions({
      workName,
      selectedMood,
      elapsedTime,
      notes,
      getStartTime,
      setSessions,
      setTemplates,
      resetForm,
    });

  return createWorkTrackerSessionActionsResult({
    handleCancelSession,
    handleDeleteSession,
    handleSaveSession,
    resetForm,
  });
};
