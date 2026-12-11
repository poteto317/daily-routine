import { roundCoordinate } from "../../api/roundCoordinate";

describe("roundCoordinate", () => {
  it("小数点以下 2 桁に丸める", () => {
    expect(roundCoordinate(35.6762)).toBe(35.68);
    expect(roundCoordinate(35.674)).toBe(35.67);
  });
});
