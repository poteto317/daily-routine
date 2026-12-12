import { formatWeatherFooterText } from "../helpers";
import { WEATHER_FOOTER_TEXT } from "../texts";

interface WeatherFooterProps {
  lastUpdated: string;
}

export const WeatherFooter = ({ lastUpdated }: WeatherFooterProps) => {
  return (
    <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-300">
      <p className="text-xs text-gray-500 dark:text-gray-600 text-center">
        {formatWeatherFooterText(lastUpdated)}
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-600 text-center">
        {WEATHER_FOOTER_TEXT.placeNameLabel}{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          {WEATHER_FOOTER_TEXT.placeNameAttribution}
        </a>
      </p>
    </div>
  );
};
