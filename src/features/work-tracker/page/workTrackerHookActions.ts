import type {
  ResetFormParams,
  SaveSessionParams,
} from "./workTrackerSessionParams";
import type { MutableRefObject } from "react";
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

export const createWorkTrackerStartTimeRefActions = (
  startTimeRef: MutableRefObject<Date | null>,
) => {
  return {
    clearStartTime: () => {
      startTimeRef.current = null;
    },
    setStartTime: (date: Date) => {
      startTimeRef.current = date;
    },
    getStartTime: () => startTimeRef.current,
  };
};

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
