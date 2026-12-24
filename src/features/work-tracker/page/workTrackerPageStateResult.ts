import { pickFields } from "@/lib/pickFields";
import type { WorkTrackerSessionFormState } from "./workTrackerSessionFormStateResult";
import type { WorkSessionsByTemplate } from "@/lib/storage";
import type { WorkSession, WorkTemplate } from "@/types/routine";

type WorkTrackerPageStateResultArgs = WorkTrackerSessionFormState & {
  sessions: WorkSession[];
  sessionsByTemplate: WorkSessionsByTemplate;
  templates: WorkTemplate[];
  isRunning: boolean;
  elapsedTime: number;
  startTimer: () => void;
  stopTimer: () => void;
  handleSaveSession: () => void;
  handleCancelSession: () => void;
  handleDeleteSession: (sessionId: string) => void;
};

export const createWorkTrackerPageStateResult = (
  args: WorkTrackerPageStateResultArgs,
) =>
  pickFields(
    args,
    "sessions",
    "sessionsByTemplate",
    "templates",
    "isRunning",
    "elapsedTime",
    "showInputForm",
    "showTemplateDropdown",
    "workName",
    "notes",
    "selectedMood",
    "selectedTemplate",
    "setWorkName",
    "setNotes",
    "setSelectedMood",
    "setSelectedTemplate",
    "setShowTemplateDropdown",
    "setShowInputForm",
    "startTimer",
    "stopTimer",
    "handleSaveSession",
    "handleCancelSession",
    "handleDeleteSession",
  );
