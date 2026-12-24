import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  rewriteShorthand,
  scanTailwindShorthand,
} from "../tailwind/shorthand-scan.mjs";

test("置換した属性だけ空白を揃え、元の行番号で全件報告する", () => {
  const source = `className="  grow   hover:flex-grow "
className='flex-grow
 flex-shrink-0'
className="flex-grow-0"`;
  const { nextSource, issues } = rewriteShorthand(source, "a.tsx");
  assert.equal(
    nextSource,
    `className="  grow   hover:flex-grow "
className='grow shrink-0'
className="grow-0"`,
  );
  assert.deepEqual(issues, [
    { filePath: "a.tsx", line: 2, before: "flex-grow", after: "grow" },
    { filePath: "a.tsx", line: 2, before: "flex-shrink-0", after: "shrink-0" },
    { filePath: "a.tsx", line: 4, before: "flex-grow-0", after: "grow-0" },
  ]);
});

test("検査のみなら元の内容を保ち、修正時は対象拡張子だけを書き換える", (t) => {
  const rootDir = mkdtempSync(join(tmpdir(), "shorthand-"));
  t.after(() => rmSync(rootDir, { recursive: true, force: true }));
  const file = join(rootDir, "a.tsx");
  const ignored = join(rootDir, "a.txt");
  const source = 'className="flex-shrink"';
  for (const path of [file, ignored]) writeFileSync(path, source);
  const scan = (shouldFix) =>
    scanTailwindShorthand({ rootDir, targetDir: rootDir, shouldFix });
  const report = scan(false);
  assert.equal(report.issues.length, 1);
  assert.equal(readFileSync(file, "utf8"), source);
  assert.deepEqual(scan(true), report);
  assert.equal(readFileSync(file, "utf8"), 'className="shrink"');
  assert.equal(readFileSync(ignored, "utf8"), source);
  assert.deepEqual(scan(true).issues, []);
});
