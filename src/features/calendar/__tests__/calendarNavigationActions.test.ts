import { checkCalendarNavigation } from "./calendarCases";
import {
  createAchievementCalendarMonthHandler,
  createAchievementCalendarTodayHandler,
} from "../calendarNavigationActions";

describe("calendarNavigationActions", () => {
  checkCalendarNavigation({
    createAchievementCalendarMonthHandler,
    createAchievementCalendarTodayHandler,
  });
});
