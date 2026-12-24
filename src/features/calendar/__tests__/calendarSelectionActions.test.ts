import { checkCalendarSelection } from "./calendarCases";
import { createAchievementCalendarDateClickHandler } from "../calendarSelectionActions";

describe("calendarSelectionActions", () => {
  checkCalendarSelection({ createAchievementCalendarDateClickHandler });
});
