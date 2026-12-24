import { pickFields } from "@/lib/pickFields";
import type { createWorkTrackerSessionInputStateResult } from "./workTrackerSessionInputStateResult";
import type { createWorkTrackerSessionVisibilityStateResult } from "./workTrackerSessionVisibilityStateResult";

export type WorkTrackerSessionFormState = ReturnType<
  typeof createWorkTrackerSessionInputStateResult
> &
  ReturnType<typeof createWorkTrackerSessionVisibilityStateResult>;

export const createWorkTrackerSessionFormStateResult = (
  args: WorkTrackerSessionFormState,
) =>
  pickFields(
    args,
    "showInputForm",
    "showTemplateDropdown",
    "setShowInputForm",
    "setShowTemplateDropdown",
    "workName",
    "notes",
    "selectedMood",
    "selectedTemplate",
    "setWorkName",
    "setNotes",
    "setSelectedMood",
    "setSelectedTemplate",
  );
