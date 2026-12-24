import { getWeatherPresentation } from "../weatherPresentation";
import { type WeatherForecast } from "@/types/routine";
import { WEATHER_LABELS } from "../texts";
import { getTodayString } from "@/lib/storage/core";

export const getWeatherIcon = (weather: WeatherForecast["weather"]) =>
  getWeatherPresentation(weather)?.icon ?? "🌤️";
export const getWeatherLabel = (weather: WeatherForecast["weather"]) =>
  WEATHER_LABELS[getWeatherPresentation(weather)?.textKey ?? "sunny"];

export const formatDate = (dateStr: string) => {
  const date = new Date(`${dateStr}T00:00:00`);
  return `${date.getMonth() + 1}/${date.getDate()}`;
};

export const formatHourlyTime = (timeStr: string) => {
  const date = new Date(timeStr);
  return `${date.getHours()}:00`;
};

export const isToday = (dateStr: string) => {
  const today = getTodayString();
  return dateStr === today;
};
