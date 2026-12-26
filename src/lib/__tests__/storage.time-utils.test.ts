import {
  getCurrentTime,
  getTodayString,
  minutesToTime,
  timeToMinutes,
} from "../storage/core";

describe("storage time utilities", () => {
  it("getTodayStringはYYYY-MM-DD形式で返す", () => {
    expect(getTodayString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("getCurrentTimeはHH:mm形式で返す", () => {
    expect(getCurrentTime()).toMatch(/^\d{2}:\d{2}$/);
  });

  it("timeToMinutes/minutesToTimeを相互変換できる", () => {
    expect(timeToMinutes("09:00")).toBe(540);
    expect(timeToMinutes("23:59")).toBe(1439);
    expect(minutesToTime(540)).toBe("09:00");
    expect(minutesToTime(1439)).toBe("23:59");
  });
});

describe("JST 基準の時刻", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("getCurrentTime は JST の時刻を返す", () => {
    // 2026-08-13 07:00 JST = 2026-08-12 22:00 UTC
    jest.useFakeTimers().setSystemTime(new Date("2026-08-12T22:00:00Z"));

    expect(getCurrentTime()).toBe("07:00");
  });
});
