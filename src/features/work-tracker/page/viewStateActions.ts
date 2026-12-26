import type { MoodType, WorkSession, WorkTemplate } from "@/types/routine";

type InitialWorkTrackerPageStateArgs = {
  sessions: WorkSession[];
  templates: WorkTemplate[];
};

type EmptyWorkTrackerFormState = {
  elapsedTime: number;
  showInputForm: boolean;
  showTemplateDropdown: boolean;
  workName: string;
  notes: string;
  selectedMood: MoodType;
  selectedTemplate: WorkTemplate | null;
};

/**
 * 画面の初期状態。戻り値型として宣言し、selectedMood・selectedTemplate を
 * as で広げずに検査する（as だと綴り違いの文字列も通ってしまうため）。
 */
type InitialWorkTrackerPageState = InitialWorkTrackerPageStateArgs &
  EmptyWorkTrackerFormState & {
    isRunning: boolean;
  };

/** フォームの空の状態。画面の初期値と、保存・取消後の戻し先はすべてこれに従う */
export const createEmptyWorkTrackerFormState =
  (): EmptyWorkTrackerFormState => ({
    elapsedTime: 0,
    showInputForm: false,
    showTemplateDropdown: false,
    workName: "",
    notes: "",
    selectedMood: "normal",
    selectedTemplate: null,
  });

export const createInitialWorkTrackerPageState = ({
  sessions,
  templates,
}: InitialWorkTrackerPageStateArgs): InitialWorkTrackerPageState => {
  return {
    sessions,
    templates,
    isRunning: false,
    ...createEmptyWorkTrackerFormState(),
  };
};

export const createInvalidWorkNameHandler = (
  message: string,
  alertFn: (message?: string) => void = window.alert,
) => {
  return () => {
    alertFn(message);
  };
};

export const createDeleteSessionConfirmation = (
  message: string,
  confirmFn: (message?: string) => boolean = window.confirm,
) => {
  return () => confirmFn(message);
};
