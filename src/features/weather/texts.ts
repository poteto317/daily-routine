import weatherTexts from "./locales/ja.json";

export const WEATHER_DESCRIPTIONS = weatherTexts.weatherCode;
export const WEATHER_LABELS = weatherTexts.weatherLabels;
export const TODAY_WEATHER_CARD_TEXT = weatherTexts.todayWeatherCard;
export const WEATHER_FOOTER_TEXT = weatherTexts.weatherFooter;
export const WEATHER_HEADER_TEXT = weatherTexts.weatherStatus.header;
export const WEATHER_ERROR_STATE_TEXT = weatherTexts.weatherStatus.errorState;
export const WEATHER_LOADING_STATE_TEXT =
  weatherTexts.weatherStatus.loadingState;
export const WEATHER_STATUS_MESSAGES = weatherTexts.weatherStatus.messages;
export const GEOLOCATION_MESSAGES = weatherTexts.geolocation;
export { WEEKDAY_LABELS as WEATHER_DAY_NAMES } from "@/config/weekdays";
export const WEATHER_CONSOLE_MESSAGES = weatherTexts.consoleMessages;
export const HOURLY_FORECAST_SECTION_TEXT = weatherTexts.hourlyForecast;
export const WEEKLY_FORECAST_SECTION_TEXT = weatherTexts.weeklyForecast;
export const WEATHER_PAGE_TEXT = weatherTexts.weatherPage;
export const WEATHER_REFRESH_TEXT = weatherTexts.weatherPage.refresh;
export const WEATHER_LOCATION_SETTINGS_TEXT = weatherTexts.locationSettings;
