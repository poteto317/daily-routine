import { pickFields } from "@/lib/pickFields";
type WorkTrackerSessionActionsResultArgs = {
  handleCancelSession: () => void;
  handleDeleteSession: (sessionId: string) => void;
  handleSaveSession: () => void;
};

export const createWorkTrackerSessionActionsResult = (
  args: WorkTrackerSessionActionsResultArgs,
) =>
  pickFields(
    args,
    "handleCancelSession",
    "handleDeleteSession",
    "handleSaveSession",
  );
