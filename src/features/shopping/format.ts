import texts from "./locales/ja.json";
import type { Schedule } from "./schedule";

const number = new Intl.NumberFormat("ja-JP");
export const yen = (amount: number | null) =>
  amount === null
    ? texts.common.priceEmpty
    : number.format(amount) + texts.common.yen;
export function dateLabel(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return year + "年" + month + "月" + date + "日";
}

export function scheduleLabel(schedule: Schedule, previous?: Schedule | null) {
  const changed = previous && previous.days !== schedule.days;
  const before = changed ? previous.days + texts.common.days + " → " : "";
  return (
    texts.common.next +
    " " +
    dateLabel(schedule.due) +
    " ・ " +
    before +
    schedule.days +
    texts.common.days
  );
}
