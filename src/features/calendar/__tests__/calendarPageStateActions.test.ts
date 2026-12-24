import {
  checkCalendarSelection,
  checkCalendarNavigation,
} from "./calendarCases";

import {
  createAchievementCalendarDateClickHandler,
  createAchievementCalendarMonthHandler,
  createAchievementCalendarTodayHandler,
} from "../calendarPageStateActions";

describe("calendarPageStateActions", () => {
  checkCalendarNavigation({
    createAchievementCalendarMonthHandler,
    createAchievementCalendarTodayHandler,
  });

  checkCalendarSelection({ createAchievementCalendarDateClickHandler });
});
