import { getRoutines } from "@/features/routine/storage";
import { getSettings } from "@/features/settings/storage";
import { formatDuration } from "../core";
import * as storageExports from "../index";

describe("storage exports barrels", () => {
  it("共通層から使う関数だけを、実体と同じ参照で公開する", () => {
    expect({ ...storageExports }).toEqual({
      formatDuration,
      getRoutines,
      getSettings,
    });
  });
});
