/** @jest-environment node */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DETAILED_TEST_CASES } from "@/features/test-matrix/detailedTestCases";
import { buildInitialData } from "@/features/test-matrix/initialData";

it("Android の全項目・詳細・初期メモが Web と一致する（更新は node tools/generate-android-matrix.js）", () => {
  const path = join(__dirname, "../../android/app/src/main/assets/matrix.json");
  expect(existsSync(path)).toBe(true);
  const matrix = JSON.parse(readFileSync(path, "utf8"));
  expect(matrix.categories).toStrictEqual(buildInitialData());
  expect(matrix.details).toStrictEqual(DETAILED_TEST_CASES);
});
