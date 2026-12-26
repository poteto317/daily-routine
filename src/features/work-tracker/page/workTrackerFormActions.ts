import type { ResetFormParams } from "./workTrackerSessionParams";
import { createEmptyWorkTrackerFormState } from "./viewStateActions";

export const createWorkTrackerResetFormAction = (params: ResetFormParams) => {
  return () => {
    const {
      setWorkName,
      setNotes,
      setSelectedMood,
      setSelectedTemplate,
      setElapsedTime,
      setShowInputForm,
      setShowTemplateDropdown,
      clearStartTime,
    } = params;

    const empty = createEmptyWorkTrackerFormState();
    setWorkName(empty.workName);
    setNotes(empty.notes);
    setSelectedMood(empty.selectedMood);
    setSelectedTemplate(empty.selectedTemplate);
    setElapsedTime(empty.elapsedTime);
    setShowInputForm(empty.showInputForm);
    setShowTemplateDropdown(empty.showTemplateDropdown);
    clearStartTime();
  };
};
