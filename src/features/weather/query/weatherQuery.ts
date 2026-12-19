import { queryOptions, type QueryClient } from "@tanstack/react-query";
import {
  fetchWeatherDataInStages,
  type StagedWeatherData,
} from "../weather-api";

const weatherQueryOptions = (
  latitude: number,
  longitude: number,
  includeHourly: boolean,
) =>
  queryOptions<StagedWeatherData>({
    queryKey: ["weather", latitude, longitude, includeHourly] as const,
    queryFn: () => fetchWeatherDataInStages(latitude, longitude, includeHourly),
    // 予報の鮮度（30 分・12 時間）は localStorage の保存だけで判定する。
    // ここにも残すと、日付の切り替わりや場所の変更のときに 2 つの保存が食い違う
    staleTime: 0,
    gcTime: 0,
  });

/** 予報と地名を取りに行く。同じ場所の取得が進行中なら、その結果を共有する */
export const fetchSharedWeatherDataInStages = (
  queryClient: QueryClient,
  latitude: number,
  longitude: number,
  includeHourly: boolean,
): Promise<StagedWeatherData> =>
  queryClient.fetchQuery(
    weatherQueryOptions(latitude, longitude, includeHourly),
  );
