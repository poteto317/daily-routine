import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type WorkTrackerSessionVisibilityStateResultInput = {
  showInputForm: boolean;
  setShowInputForm: Dispatch<SetStateAction<boolean>>;
  showTemplateDropdown: boolean;
  setShowTemplateDropdown: Dispatch<SetStateAction<boolean>>;
};

export const createWorkTrackerSessionVisibilityStateResult = (
  args: WorkTrackerSessionVisibilityStateResultInput,
) =>
  pickFields(
    args,
    "showInputForm",
    "setShowInputForm",
    "showTemplateDropdown",
    "setShowTemplateDropdown",
  );
