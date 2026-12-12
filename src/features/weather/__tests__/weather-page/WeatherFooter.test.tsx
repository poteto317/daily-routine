import { render, screen } from "@testing-library/react";
import { WeatherFooter } from "../../page/WeatherFooter";

it("地名の出典として OpenStreetMap の帰属表示を出す", () => {
  render(<WeatherFooter lastUpdated="2026-12-13T00:00:00.000Z" />);
  const link = screen.getByRole("link", {
    name: "© OpenStreetMap contributors",
  });
  expect(link).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/copyright",
  );
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
