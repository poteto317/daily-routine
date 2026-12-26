/** @jest-environment node */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const readConfig = (name: string) =>
  readFileSync(join(__dirname, "..", "..", name), "utf8");
const firebase = JSON.parse(readConfig("firebase.json")) as {
  functions: { source: string }[];
};

it("Firebase Hosting にビルド成果物の公開先を設定しない", () => {
  expect(firebase).not.toHaveProperty("hosting");
});

it("Vercel CLI の除外先を Functions のソースに合わせる", () => {
  const rules = readConfig(".vercelignore").split(/\r?\n/);
  expect(firebase.functions).toContainEqual(
    expect.objectContaining({ source: "firebase-functions" }),
  );
  for (const { source } of firebase.functions) {
    expect(rules).toContain(`${source}/`);
  }
  expect(rules).not.toContain("functions/");
});

it("Vercel の関数を東京で動かす", () => {
  const vercel = JSON.parse(readConfig("vercel.json")) as {
    regions?: string[];
  };

  expect(vercel.regions).toEqual(["hnd1"]);
});
