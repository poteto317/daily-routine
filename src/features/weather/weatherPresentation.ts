import type { WeatherType } from "@/types/routine";
import type { WEATHER_DESCRIPTIONS, WEATHER_LABELS } from "./texts";

type WeatherPresentation = {
  icon: string;
  textKey: keyof typeof WEATHER_DESCRIPTIONS & keyof typeof WEATHER_LABELS;
};

const presentation: Record<WeatherType, WeatherPresentation> = {
  sunny: { icon: "☀️", textKey: "sunny" },
  "partly-cloudy": { icon: "⛅", textKey: "partlyCloudy" },
  cloudy: { icon: "☁️", textKey: "cloudy" },
  rainy: { icon: "🌧️", textKey: "rainy" },
  snowy: { icon: "❄️", textKey: "snowy" },
};

// 古い保存データなど、型外の値には呼び出し元ごとの既定値を使う。
export const getWeatherPresentation = (weather: WeatherType) =>
  typeof weather === "string" && Object.hasOwn(presentation, weather)
    ? presentation[weather]
    : undefined;
