import { type WeatherForecast } from "@/types/routine";
import { ForecastDayButton } from "./ForecastDayButton";
import { WEEKLY_FORECAST_SECTION_TEXT } from "../texts";

interface WeeklyForecastSectionProps {
  forecasts: WeatherForecast[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
}

export const WeeklyForecastSection = ({
  forecasts,
  selectedDate,
  onSelectDate,
}: WeeklyForecastSectionProps) => {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-900 mb-4">
        {WEEKLY_FORECAST_SECTION_TEXT.title}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {forecasts.map((forecast) => (
          <ForecastDayButton
            key={forecast.date}
            forecast={forecast}
            selected={selectedDate === forecast.date}
            onSelectDate={onSelectDate}
          />
        ))}
      </div>
    </div>
  );
};
