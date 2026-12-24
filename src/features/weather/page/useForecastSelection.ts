import { useState } from "react";
import { type WeatherData } from "../api";
import { formatDate } from "./format";
import {
  getHourlyForecastsForDate,
  resolveSelectedForecastDate,
} from "./hourlySelection";

export const useForecastSelection = (data: WeatherData) => {
  const forecastDates = data.forecasts.map((forecast) => forecast.date);
  const [selectedDate, setSelectedDate] = useState<string | null>(() =>
    resolveSelectedForecastDate(forecastDates, null),
  );
  const effectiveSelectedDate = resolveSelectedForecastDate(
    forecastDates,
    selectedDate,
  );

  const selectedForecast =
    data.forecasts.find(
      (forecast) => forecast.date === effectiveSelectedDate,
    ) ?? data.forecasts[0];
  const selectedHourly = getHourlyForecastsForDate(
    data.hourly,
    effectiveSelectedDate,
  );

  return {
    selectedDate: effectiveSelectedDate,
    setSelectedDate,
    selectedHourly,
    selectedDateLabel: selectedForecast
      ? `${formatDate(selectedForecast.date)} ${selectedForecast.dayOfWeek}`
      : undefined,
  };
};
