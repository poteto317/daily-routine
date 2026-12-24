import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { isDirectRun } from "../is-direct-run.mjs";

test("空白と記号を含む相対パスでもエントリーポイントだけを実行する", () => {
  const entry = "./tools/例 #1.mjs";
  const url = pathToFileURL(entry).href;
  assert.equal(isDirectRun(url, entry), true);
  assert.equal(isDirectRun(url, "./other.mjs"), false);
  assert.equal(isDirectRun(url, ""), false);
});
