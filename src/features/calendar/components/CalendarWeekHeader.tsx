import { WEEKDAYS } from "@/config/weekdays";
import { getWeekDayClassName } from "../helpers";

export const CalendarWeekHeader = () => {
  return (
    <div className="grid grid-cols-7 gap-1 mb-2 mt-6">
      {WEEKDAYS.map(({ label, value }) => (
        <div key={value} className={getWeekDayClassName(value)}>
          {label}
        </div>
      ))}
    </div>
  );
};
