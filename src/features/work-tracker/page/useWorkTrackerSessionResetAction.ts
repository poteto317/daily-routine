import type { ResetFormParams } from "./workTrackerSessionParams";
import { useCallback } from "react";
import { createWorkTrackerResetFormHandler } from "./workTrackerHookActions";

export const useWorkTrackerSessionResetAction = ({
  clearStartTime,
  setElapsedTime,
  setNotes,
  setSelectedMood,
  setSelectedTemplate,
  setShowInputForm,
  setShowTemplateDropdown,
  setWorkName,
}: ResetFormParams) => {
  return useCallback(() => {
    createWorkTrackerResetFormHandler({
      setWorkName,
      setNotes,
      setSelectedMood,
      setSelectedTemplate,
      setElapsedTime,
      setShowInputForm,
      setShowTemplateDropdown,
      clearStartTime,
    })();
  }, [
    clearStartTime,
    setElapsedTime,
    setNotes,
    setSelectedMood,
    setSelectedTemplate,
    setShowInputForm,
    setShowTemplateDropdown,
    setWorkName,
  ]);
};
