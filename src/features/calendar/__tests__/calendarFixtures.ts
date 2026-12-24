import { screen } from "@testing-library/react";

export const getHighlightedDay = () =>
  screen
    .getAllByRole("button")
    .find((button) => button.className.includes("ring"))
    ?.textContent?.trim();
