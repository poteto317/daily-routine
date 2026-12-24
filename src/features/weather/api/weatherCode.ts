import { getWeatherPresentation } from "../weatherPresentation";
import { type WeatherForecast } from "@/types/routine";
import { WEATHER_DESCRIPTIONS } from "../texts";

export const mapWeatherCodeToType = (
  code: number,
): WeatherForecast["weather"] => {
  if (code === 0) return "sunny";
  if (code >= 1 && code <= 3) return code === 1 ? "partly-cloudy" : "cloudy";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return "snowy";
  }
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    return "rainy";
  }
  return "partly-cloudy";
};

export const getWeatherDescription = (
  weather: WeatherForecast["weather"],
): string => {
  const entry = getWeatherPresentation(weather);
  return entry ? WEATHER_DESCRIPTIONS[entry.textKey] : "";
};
