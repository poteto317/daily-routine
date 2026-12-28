// Web の項目・詳細を変更したら node tools/generate-android-matrix.js で更新する。
const { mkdirSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { format } = require("prettier");

require("ts-node").register({
  transpileOnly: true,
  compilerOptions: { module: "CommonJS", moduleResolution: "Node" },
});
const { buildInitialData } = require("../src/features/test-matrix/initialData");
const {
  DETAILED_TEST_CASES,
} = require("../src/features/test-matrix/detailedTestCases");

async function generate() {
  const path = join(__dirname, "../android/app/src/main/assets/matrix.json");
  const data = { categories: buildInitialData(), details: DETAILED_TEST_CASES };
  const json = await format(JSON.stringify(data), { parser: "json" });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, json);
}

generate();
