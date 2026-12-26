import type { Dispatch, SetStateAction } from "react";
import { getTodayPomodoros, incrementTodayPomodoros } from "./storage";
import type { TimerState } from "./pomodoroDisplay";
import {
  applyPomodoroCompletion,
  createResetTimerState,
  createSkipToBreakState,
  createStartTimerState,
  type TimerControlState,
} from "./pomodoroTimerActions";
import {
  applyPomodoroTimerControlState,
  createPausedPomodoroState,
} from "./pomodoroViewStateActions";

type SetBoolean = Dispatch<SetStateAction<boolean>>;
type SetNumber = Dispatch<SetStateAction<number>>;
type SetTimerState = Dispatch<SetStateAction<TimerState>>;
type TimerControlSetters = {
  setIsRunning: SetBoolean;
  setTimerState: SetTimerState;
  setTimeLeft: SetNumber;
};

const createPomodoroControlAction =
  (setters: TimerControlSetters, createNextState: () => TimerControlState) =>
  () => {
    applyPomodoroTimerControlState({
      ...setters,
      nextState: createNextState(),
    });
  };

export const createHandleTimerCompleteAction = (params: {
  timerState: TimerState;
  focusMinutes: number;
  breakMinutes: number;
  audio: HTMLAudioElement | null;
  setIsRunning: SetBoolean;
  setCompletedToday: SetNumber;
  setTimerState: SetTimerState;
  setTimeLeft: SetNumber;
}) => {
  const {
    timerState,
    focusMinutes,
    breakMinutes,
    audio,
    setIsRunning,
    setCompletedToday,
    setTimerState,
    setTimeLeft,
  } = params;

  return () => {
    applyPomodoroCompletion({
      timerState,
      focusMinutes,
      breakMinutes,
      audio,
      incrementTodayPomodoros,
      getTodayPomodoros,
      setIsRunning,
      setCompletedToday,
      setTimerState,
      setTimeLeft,
    });
  };
};

export const createPauseTimerAction = (params: {
  setIsRunning: SetBoolean;
}) => {
  const { setIsRunning } = params;

  return () => {
    setIsRunning(createPausedPomodoroState().isRunning);
  };
};

export const createResetTimerAction = ({
  focusMinutes,
  ...setters
}: TimerControlSetters & { focusMinutes: number }) =>
  createPomodoroControlAction(setters, () =>
    createResetTimerState(focusMinutes),
  );

export const createSkipToBreakAction = ({
  breakMinutes,
  ...setters
}: TimerControlSetters & { breakMinutes: number }) =>
  createPomodoroControlAction(setters, () =>
    createSkipToBreakState(breakMinutes),
  );

export const createStartTimerAction = ({
  timerState,
  focusMinutes,
  timeLeft,
  ...setters
}: TimerControlSetters & {
  timerState: TimerState;
  focusMinutes: number;
  timeLeft: number;
}) =>
  createPomodoroControlAction(setters, () =>
    createStartTimerState(timerState, focusMinutes, timeLeft),
  );
