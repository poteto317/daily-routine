import { checkMatrixUpdates } from "./matrixCases";
import { DETAILED_TEST_CASES } from "../detailedTestCases";
import {
  updateDetailCaseNote,
  updateDetailCaseStatus,
  updateTestMatrixItemNote,
  updateTestMatrixItemStatus,
} from "../testMatrixDataMutations";

describe("testMatrixDataMutations", () => {
  checkMatrixUpdates({
    updateDetailCaseNote,
    updateDetailCaseStatus,
    updateTestMatrixItemNote,
    updateTestMatrixItemStatus,
  });
});

it("詳細が未選択なら同じ参照、未登録なら選択した項目にだけ空配列を作る", () => {
  const data = { "1-2": DETAILED_TEST_CASES["1-2"] };
  expect(updateDetailCaseNote(data, null, "missing", "note")).toBe(data);
  expect(updateDetailCaseNote(data, "new", "missing", "note")).toEqual({
    ...data,
    new: [],
  });
  const next = updateDetailCaseStatus(data, "1-2", "missing", "sp");
  expect(next["1-2"]).not.toBe(data["1-2"]);
  expect(next["1-2"][0]).toBe(data["1-2"][0]);
});
