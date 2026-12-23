import type { WeatherData } from "../api";
import type { StoredForecast } from "../cache";
import { getSelectedWeatherLocation } from "../selectedLocation";
import { formatCoordinates, getLocationName } from "../weather-api";
import {
  getCachedWeatherData,
  updateCachedWeatherLocation,
} from "../weather-cache";
import { nameWeatherData } from "./pageStateActions";

/** 選択中の場所の、端末に保存した予報 */
export const readStoredWeather = () => {
  const { latitude, longitude } = getSelectedWeatherLocation();
  return getCachedWeatherData(latitude, longitude);
};

/** 地名が決まる前に保存された予報なら、地名だけを取りに行く */
export const loadMissingLocationName = ({
  weatherData,
  latitude,
  longitude,
}: StoredForecast): Promise<WeatherData | null> | null =>
  weatherData.location === formatCoordinates(latitude, longitude)
    ? nameWeatherData({
        weatherData,
        latitude,
        longitude,
        lateLocation: getLocationName(latitude, longitude),
        updateCachedWeatherLocation,
      })
    : null;
