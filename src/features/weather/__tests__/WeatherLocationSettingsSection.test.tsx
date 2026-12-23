import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  WEATHER_CACHE_KEY,
  WEATHER_PREFERRED_LOCATION_KEY,
} from "../weather-cache";
import { WeatherLocationSettingsSection } from "../settings/WeatherLocationSettingsSection";

const resetButton = () =>
  screen.getByRole("button", { name: "現在地をリセット" });

describe("WeatherLocationSettingsSection", () => {
  beforeEach(() => localStorage.clear());

  it("保存済みの現在地が無いときはボタンを押せない", () => {
    render(<WeatherLocationSettingsSection />);

    expect(resetButton()).toBeDisabled();
    expect(
      screen.getByText("保存済みの現在地はありません"),
    ).toBeInTheDocument();
  });

  it("リセットすると保存済みの現在地とキャッシュを消す", () => {
    localStorage.setItem(
      WEATHER_PREFERRED_LOCATION_KEY,
      JSON.stringify({ latitude: 35, longitude: 139 }),
    );
    localStorage.setItem(WEATHER_CACHE_KEY, "{}");
    render(<WeatherLocationSettingsSection />);

    fireEvent.click(resetButton());

    expect(localStorage.getItem(WEATHER_PREFERRED_LOCATION_KEY)).toBeNull();
    expect(localStorage.getItem(WEATHER_CACHE_KEY)).toBeNull();
    expect(resetButton()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "保存済み現在地をリセットしました",
    );
    expect(
      screen.queryByText("保存済みの現在地はありません"),
    ).not.toBeInTheDocument();
  });

  it("別のタブで現在地が保存されるとボタンが押せるようになる", () => {
    render(<WeatherLocationSettingsSection />);

    act(() => {
      localStorage.setItem(
        WEATHER_PREFERRED_LOCATION_KEY,
        JSON.stringify({ latitude: 35, longitude: 139 }),
      );
      window.dispatchEvent(new StorageEvent("storage"));
    });

    expect(resetButton()).toBeEnabled();
  });
});
