import type {
  ResetFormParams,
  SaveSessionParams,
} from "./workTrackerSessionParams";
import type { WorkSession } from "@/types/routine";
import {
  createWorkTrackerCancelSessionHandler,
  createWorkTrackerDeleteSessionHandler,
  createWorkTrackerResetFormAction,
  createWorkTrackerSaveSessionHandler,
  createWorkTrackerStartTimerAction,
  createWorkTrackerStopTimerAction,
} from "./workTrackerPageStateActions";

type SetValue<T> = (value: T) => void;

export const createWorkTrackerResetFormHandler = (params: ResetFormParams) => {
  return () => {
    createWorkTrackerResetFormAction(params)();
  };
};

export const createWorkTrackerStartTimerHandler = (params: {
  setElapsedTime: SetValue<number>;
  setIsRunning: SetValue<boolean>;
  setStartTime: (date: Date) => void;
}) => {
  return () => {
    createWorkTrackerStartTimerAction(params)();
  };
};

export const createWorkTrackerStopTimerHandler = (params: {
  setIsRunning: SetValue<boolean>;
  setShowInputForm: SetValue<boolean>;
}) => {
  return () => {
    createWorkTrackerStopTimerAction(params)();
  };
};

export const createWorkTrackerSaveSessionHookHandler = (
  params: SaveSessionParams,
) => {
  return () => {
    createWorkTrackerSaveSessionHandler(params)();
  };
};

export const createWorkTrackerCancelSessionHookHandler = (
  resetForm: () => void,
) => {
  return () => {
    createWorkTrackerCancelSessionHandler(resetForm)();
  };
};

export const createWorkTrackerDeleteSessionHookHandler = (params: {
  setSessions: SetValue<WorkSession[]>;
}) => {
  return (sessionId: string) => {
    createWorkTrackerDeleteSessionHandler(params)(sessionId);
  };
};
