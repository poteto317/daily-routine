import { replayLastStorageWriteFailure } from "@/lib/storage/core";
import { duplicatePresetAndReload } from "../presetDuplicateWorkflow";
import { getPresets, savePresets } from "../storage";
import { createPreset } from "./storageTestFixtures";

describe("duplicatePresetAndReload", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    replayLastStorageWriteFailure();
  });

  it("複製を保存し、保存後の一覧を返す", () => {
    const preset = createPreset({ id: "preset-1" });
    savePresets([preset]);

    const result = duplicatePresetAndReload(getPresets(), preset.id);

    expect(result).toHaveLength(2);
    expect(result).toEqual(getPresets());
  });

  it("対象のプリセットが無ければ null を返し、保存内容を変えない", () => {
    const preset = createPreset({ id: "preset-1" });
    savePresets([preset]);

    expect(duplicatePresetAndReload(getPresets(), "missing")).toBeNull();
    expect(getPresets()).toEqual([preset]);
  });

  it("複製の永続化に失敗したら null を返し、保存内容を変えない", () => {
    const preset = createPreset({ id: "preset-1" });
    savePresets([preset]);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    expect(duplicatePresetAndReload(getPresets(), preset.id)).toBeNull();
    expect(getPresets()).toEqual([preset]);
  });
});
