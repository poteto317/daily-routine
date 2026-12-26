/** @jest-environment node */
import { countDeviceStatuses } from "../statusHelpers";
import type { CheckStatus } from "../types";

describe("countDeviceStatuses", () => {
  it.each<[CheckStatus, CheckStatus, [number, number, number]]>([
    ["ok", "ok", [1, 0, 0]],
    ["ok", "ng", [0, 1, 0]],
    ["ng", "ok", [0, 1, 0]],
    ["ng", "ng", [0, 1, 0]],
    ["ok", "unchecked", [0, 0, 1]],
    ["unchecked", "ok", [0, 0, 1]],
    ["unchecked", "unchecked", [0, 0, 1]],
    // NG と未確認は重ねて数える
    ["ng", "unchecked", [0, 1, 1]],
    ["unchecked", "ng", [0, 1, 1]],
    // 対象外が混ざると OK にも未確認にも数えない
    ["ok", "na", [0, 0, 0]],
    ["na", "na", [0, 0, 0]],
  ])(
    "PC が %s、SP が %s の組を [OK, NG, 未確認] = %j と数える",
    (pc, sp, [okCount, ngCount, uncheckedCount]) => {
      expect(countDeviceStatuses([{ pc, sp }])).toEqual({
        okCount,
        ngCount,
        uncheckedCount,
      });
    },
  );

  it("複数の組を合計し、空なら全部 0 を返す", () => {
    expect(
      countDeviceStatuses([
        { pc: "ok", sp: "ok" },
        { pc: "ok", sp: "ok" },
        { pc: "ng", sp: "unchecked" },
      ]),
    ).toEqual({ okCount: 2, ngCount: 1, uncheckedCount: 1 });
    expect(countDeviceStatuses([])).toEqual({
      okCount: 0,
      ngCount: 0,
      uncheckedCount: 0,
    });
  });
});
