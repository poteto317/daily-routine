import { isHoliday } from "../holidays";

describe("holidays", () => {
  describe("isHoliday", () => {
    it("元日（1月1日）を祝日として認識", () => {
      const date = new Date("2024-01-01");
      expect(isHoliday(date)).toBe(true);
    });

    it("建国記念の日（2月11日）を祝日として認識", () => {
      const date = new Date("2024-02-11");
      expect(isHoliday(date)).toBe(true);
    });

    it("天皇誕生日（2月23日）を祝日として認識", () => {
      const date = new Date("2024-02-23");
      expect(isHoliday(date)).toBe(true);
    });

    it("昭和の日（4月29日）を祝日として認識", () => {
      const date = new Date("2024-04-29");
      expect(isHoliday(date)).toBe(true);
    });

    it("憲法記念日（5月3日）を祝日として認識", () => {
      const date = new Date("2024-05-03");
      expect(isHoliday(date)).toBe(true);
    });

    it("みどりの日（5月4日）を祝日として認識", () => {
      const date = new Date("2024-05-04");
      expect(isHoliday(date)).toBe(true);
    });

    it("こどもの日（5月5日）を祝日として認識", () => {
      const date = new Date("2024-05-05");
      expect(isHoliday(date)).toBe(true);
    });

    it("山の日（8月11日）を祝日として認識", () => {
      const date = new Date("2024-08-11");
      expect(isHoliday(date)).toBe(true);
    });

    it("文化の日（11月3日）を祝日として認識", () => {
      const date = new Date("2024-11-03");
      expect(isHoliday(date)).toBe(true);
    });

    it("勤労感謝の日（11月23日）を祝日として認識", () => {
      const date = new Date("2024-11-23");
      expect(isHoliday(date)).toBe(true);
    });

    it("通常の平日を祝日として認識しない", () => {
      const date = new Date("2024-01-10"); // 水曜日
      expect(isHoliday(date)).toBe(false);
    });

    it("春分の日を祝日として認識", () => {
      const date = new Date("2024-03-20T00:00:00");
      expect(isHoliday(date)).toBe(true);
    });

    it("秋分の日を祝日として認識", () => {
      const date = new Date("2024-09-22T00:00:00");
      expect(isHoliday(date)).toBe(true);
    });

    it("成人の日（ハッピーマンデー）を祝日として認識", () => {
      const date = new Date("2024-01-08T00:00:00"); // 1月第2月曜日
      expect(isHoliday(date)).toBe(true);
    });

    it("振替休日（祝日が日曜日の場合の翌月曜日）を祝日として認識", () => {
      // 2024年2月11日（日）建国記念の日 -> 2月12日（月）振替休日
      const date = new Date("2024-02-12T00:00:00");
      expect(isHoliday(date)).toBe(true);
    });
  });
});
