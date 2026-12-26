import { LOCATION_DIFF_THRESHOLD } from "./constants";

type Coordinates = { latitude: number; longitude: number };

/** 値が欠けていると差が NaN になるので、「以内」で比べて偽にする */
const isNear = (saved: number, target: number): boolean =>
  Math.abs(saved - target) <= LOCATION_DIFF_THRESHOLD;

/** 保存した場所が、指定した場所と同じ予報を使える近さか */
export const isNearLocation = (
  saved: Coordinates,
  target: Coordinates,
): boolean =>
  isNear(saved.latitude, target.latitude) &&
  isNear(saved.longitude, target.longitude);
