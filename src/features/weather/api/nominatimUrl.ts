import { roundCoordinate } from "./roundCoordinate";

export const buildNominatimReverseUrl = (
  latitude: number,
  longitude: number,
): string => {
  const lat = roundCoordinate(latitude);
  const lon = roundCoordinate(longitude);
  return `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=ja`;
};
