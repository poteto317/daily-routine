import { type WeatherData } from "../api";
import { HourlyForecastSection } from "./HourlyForecastSection";
import { TodayWeatherCard } from "./TodayWeatherCard";
import { WeatherFooter } from "./WeatherFooter";
import { WeatherHeader } from "./WeatherHeader";
import { WeeklyForecastSection } from "./WeeklyForecastSection";
import { WeatherPanel } from "./WeatherPanel";
import { useForecastSelection } from "./useForecastSelection";

interface WeatherDataViewProps {
  data: WeatherData;
  isLocationLoading: boolean;
  onUseCurrentLocation: () => void;
}

export const WeatherDataView = ({
  data,
  isLocationLoading,
  onUseCurrentLocation,
}: WeatherDataViewProps) => {
  const { selectedDate, setSelectedDate, selectedHourly, selectedDateLabel } =
    useForecastSelection(data);
  return (
    <WeatherPanel>
      <WeatherHeader
        location={data.location}
        isLocationLoading={isLocationLoading}
        onUseCurrentLocation={onUseCurrentLocation}
      />
      <TodayWeatherCard forecast={data.forecasts[0]} />
      {data.hourly && (
        <HourlyForecastSection
          hourly={selectedHourly}
          selectedDateLabel={selectedDateLabel}
        />
      )}
      <WeeklyForecastSection
        forecasts={data.forecasts}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />
      <WeatherFooter lastUpdated={data.lastUpdated} />
    </WeatherPanel>
  );
};
