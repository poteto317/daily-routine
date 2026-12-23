import { getPreferredWeatherLocation } from "./weather-cache";

const TOKYO_LOCATION = { latitude: 35.6762, longitude: 139.6503 };

/** 天気を表示する場所。「現在地を使用」で保存した場所、無ければ東京 */
export const getSelectedWeatherLocation = () =>
  getPreferredWeatherLocation() ?? TOKYO_LOCATION;

export const isSelectedWeatherLocation = (
  latitude: number,
  longitude: number,
): boolean => {
  const selected = getSelectedWeatherLocation();
  return selected.latitude === latitude && selected.longitude === longitude;
};
