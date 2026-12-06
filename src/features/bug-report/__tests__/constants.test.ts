import { isBugReportImagesEnabled } from "../constants";
import {
  restoreImagesEnabledEnv,
  setImagesEnabledEnv,
} from "./imagesEnabledEnv.testUtils";

describe("isBugReportImagesEnabled", () => {
  afterEach(() => {
    restoreImagesEnabledEnv();
  });

  it('"true" のときだけ有効', () => {
    setImagesEnabledEnv("true");
    expect(isBugReportImagesEnabled()).toBe(true);
  });

  it("未設定なら無効", () => {
    setImagesEnabledEnv(undefined);
    expect(isBugReportImagesEnabled()).toBe(false);
  });

  it.each(["", "false", "TRUE", "1", " true"])('"%s" なら無効', (value) => {
    setImagesEnabledEnv(value);
    expect(isBugReportImagesEnabled()).toBe(false);
  });
});
