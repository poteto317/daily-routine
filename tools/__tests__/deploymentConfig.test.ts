/** @jest-environment node */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const readConfig = (name: string) =>
  readFileSync(join(__dirname, "..", "..", name), "utf8");
const readRules = (name: string) =>
  readConfig(name)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
const firebase = JSON.parse(readConfig("firebase.json")) as {
  functions: { source: string }[];
};

it("Firebase Hosting にビルド成果物の公開先を設定しない", () => {
  expect(firebase).not.toHaveProperty("hosting");
});

it("Android の配布物・鍵・端末設定を Git と Vercel に含めない", () => {
  const privateFiles = [
    "*.apk",
    "*.aab",
    "*.keystore",
    "*.jks",
    "google-services.json",
    "local.properties",
    "keystore.properties",
    "/android/**/build/",
  ];
  expect(readRules(".gitignore")).toEqual(expect.arrayContaining(privateFiles));
  expect(readRules(".vercelignore")).toEqual(
    expect.arrayContaining([...privateFiles, "android/"]),
  );
});

it("Vercel CLI の除外先を Functions のソースに合わせる", () => {
  const rules = readRules(".vercelignore");
  expect(firebase.functions).toContainEqual(
    expect.objectContaining({ source: "firebase-functions" }),
  );
  for (const { source } of firebase.functions) {
    expect(rules).toContain(`${source}/`);
  }
  expect(rules).not.toContain("functions/");
});

// Vercel CLI は .gitignore を除外に使わない。
it(".gitignore の全ルールを同じ順で .vercelignore に写す", () => {
  const gitRules = readRules(".gitignore");
  const vercelRules = readRules(".vercelignore");

  expect(gitRules).not.toHaveLength(0);
  // 「!」の戻しは順番で意味が変わるため、並びも含めて比べる。
  expect(vercelRules.filter((rule) => gitRules.includes(rule))).toEqual(
    gitRules,
  );
});

it("手元の除外設定だけで管理外にしている作業フォルダを Vercel へ送らない", () => {
  expect(readRules(".vercelignore")).toEqual(
    expect.arrayContaining([".claude/", ".superpowers/"]),
  );
});

it(".vercelignore だけにある「!」で除外を打ち消さない", () => {
  const readNegations = (name: string) =>
    readRules(name).filter((rule) => rule.startsWith("!"));

  expect(readNegations(".vercelignore")).toEqual(readNegations(".gitignore"));
});

it("Vercel の関数を東京で動かす", () => {
  const vercel = JSON.parse(readConfig("vercel.json")) as {
    regions?: string[];
  };

  expect(vercel.regions).toEqual(["hnd1"]);
});
