import type { ResetFormParams } from "./workTrackerSessionParams";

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

    setWorkName("");
    setNotes("");
    setSelectedMood("normal");
    setSelectedTemplate(null);
    setElapsedTime(0);
    setShowInputForm(false);
    setShowTemplateDropdown(false);
    clearStartTime();
  };
};
