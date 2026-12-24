import { pickFields } from "@/lib/pickFields";
type PomodoroTimerActionsResultArgs = {
  completedToday: number;
  handleTimerComplete: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  showSkipToBreak: boolean;
  skipToBreak: () => void;
  startTimer: () => void;
};

export const createPomodoroTimerActionsResult = (
  args: PomodoroTimerActionsResultArgs,
) =>
  pickFields(
    args,
    "completedToday",
    "handleTimerComplete",
    "pauseTimer",
    "resetTimer",
    "showSkipToBreak",
    "skipToBreak",
    "startTimer",
  );
