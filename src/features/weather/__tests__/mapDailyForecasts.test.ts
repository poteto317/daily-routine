import { mapDailyForecasts } from "../api/mapForecasts";
it("予報日を現地の0時として日曜から月曜の曜日を返す", () => {
  const days = mapDailyForecasts({
    latitude: 35,
    longitude: 139,
    timezone: "Asia/Tokyo",
    daily: {
      time: ["2026-11-01", "2026-11-02"],
      temperature_2m_max: [20, 21],
      temperature_2m_min: [10, 11],
      precipitation_probability_max: [0, 0],
      weather_code: [0, 0],
    },
  });
  expect(days.map(({ dayOfWeek }) => dayOfWeek)).toEqual(["日", "月"]);
});
