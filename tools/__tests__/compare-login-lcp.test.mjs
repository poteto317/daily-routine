import assert from "node:assert/strict";
import test from "node:test";
import { origins, order, summarize } from "../compare-login-lcp.mjs";

test("異なるローカルポートだけを許可する", () => {
  assert.deepEqual(origins(["3000", "3001"]), [
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
  ]);
  for (const ports of [
    ["3000"],
    ["3000", "3000"],
    ["0", "3001"],
    ["3000", "65536"],
    ["3000", "80@example.com"],
  ]) {
    assert.throws(() => origins(ports));
  }
});

test("前後の順を交互にし、ペア差を各版の中央値の差と区別する", () => {
  assert.deepEqual([0, 1, 2].map(order), [
    ["before", "after"],
    ["after", "before"],
    ["before", "after"],
  ]);
  const pair = (a, b) => ({
    before: { lcp: a, bytes: 10 },
    after: { lcp: b, bytes: 20 },
  });
  const pairs = [pair(100, 130), pair(90, 80), pair(50, 90), pair(300, 290)];
  assert.deepEqual(summarize(pairs), {
    before: { lcp: 95, bytes: 10 },
    after: { lcp: 110, bytes: 20 },
    delta: 10,
    beforeFirst: 35,
    afterFirst: -10,
    slower: 2,
    faster: 2,
  });
});

test("不完全な組や欠測値を拒否する", () => {
  const sample = { lcp: 2000, bytes: 100 };
  const valid = { before: sample, after: sample };
  for (const pairs of [
    [],
    [valid],
    [valid, {}],
    [valid, { before: sample, after: { bytes: 100 } }],
    [valid, { before: sample, after: { lcp: 2000, bytes: 0 } }],
  ]) {
    assert.throws(() => summarize(pairs));
  }
});
