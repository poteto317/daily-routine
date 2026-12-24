import type { Dispatch, SetStateAction } from "react";
import type { ViewMode } from "./types";

type SetCurrentDate = Dispatch<SetStateAction<Date>>;

type PeriodParams = {
  viewMode: ViewMode;
  currentDate: Date;
  year: number;
  month: number;
  setCurrentDate: SetCurrentDate;
};

const createPeriodAction =
  (
    { viewMode, currentDate, year, month, setCurrentDate }: PeriodParams,
    direction: -1 | 1,
  ) =>
  () => {
    const next =
      viewMode === "week"
        ? new Date(currentDate)
        : new Date(year, month - 1 + direction, 1);
    if (viewMode === "week")
      next.setDate(currentDate.getDate() + 7 * direction);
    setCurrentDate(next);
    return next;
  };

export const createStatisticsPreviousPeriodAction = (params: PeriodParams) =>
  createPeriodAction(params, -1);
export const createStatisticsNextPeriodAction = (params: PeriodParams) =>
  createPeriodAction(params, 1);

export const createStatisticsTodayAction = (setCurrentDate: SetCurrentDate) => {
  return () => {
    const today = new Date();
    setCurrentDate(today);
    return today;
  };
};
