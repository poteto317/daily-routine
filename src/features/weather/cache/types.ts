import { type WeatherData } from "../api";

export interface CachedWeatherData extends WeatherData {
  latitude: number;
  longitude: number;
  timestamp: number;
}

/** 端末から読んだ、表示に使える予報 */
export interface StoredForecast {
  weatherData: WeatherData;
  latitude: number;
  longitude: number;
  /** 期限が切れていて、取り直しが要る */
  isStale: boolean;
}
