import { pickFields } from "@/lib/pickFields";
type WorkTrackerSessionActionsResultArgs = {
  handleCancelSession: () => void;
  handleDeleteSession: (sessionId: string) => void;
  handleSaveSession: () => void;
  resetForm: () => void;
};

export const createWorkTrackerSessionActionsResult = (
  args: WorkTrackerSessionActionsResultArgs,
) =>
  pickFields(
    args,
    "handleCancelSession",
    "handleDeleteSession",
    "handleSaveSession",
    "resetForm",
  );
