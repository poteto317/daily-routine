import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDocumentCsp,
  assertHtmlScriptNonces,
  assertDistinctNonces,
  assertWorkerCsp,
  assertAppVersion,
  cspHeaderValues,
  verifyResponses,
} from "../verify-csp-nonce.mjs";

const documentCsp = (nonce) =>
  `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'`;

const workerCsp =
  "default-src 'self'; script-src 'self' https://www.gstatic.com; style-src 'self' 'unsafe-inline'";

test("文書の CSP が 1 本で nonce と strict-dynamic を持ち unsafe を持たない", () => {
  assert.equal(assertDocumentCsp([documentCsp("abc")], "abc"), null);
});

test("文書の CSP が 2 本、nonce 欠落、unsafe 付きなら失敗理由を返す", () => {
  assert.equal(typeof assertDocumentCsp([], "abc"), "string");
  assert.equal(
    typeof assertDocumentCsp([documentCsp("abc"), documentCsp("abc")], "abc"),
    "string",
  );
  assert.equal(
    typeof assertDocumentCsp(["script-src 'self' 'strict-dynamic'"], "abc"),
    "string",
  );
  assert.equal(
    typeof assertDocumentCsp(
      ["script-src 'self' 'nonce-abc' 'strict-dynamic' 'unsafe-inline'"],
      "abc",
    ),
    "string",
  );
  assert.equal(
    typeof assertDocumentCsp(
      ["script-src 'self' 'nonce-abc' 'strict-dynamic' 'unsafe-eval'"],
      "abc",
    ),
    "string",
  );
});

test("HTML の script に同じ nonce が無ければ失敗する", () => {
  assert.equal(
    assertHtmlScriptNonces(
      '<script src="/a.js" nonce="abc"></script><script nonce="abc">x</script>',
      "abc",
    ),
    null,
  );
  assert.equal(
    typeof assertHtmlScriptNonces('<script src="/a.js"></script>', "abc"),
    "string",
  );
  assert.equal(
    typeof assertHtmlScriptNonces('<script nonce="other"></script>', "abc"),
    "string",
  );
});

test("2 回の nonce が同じなら失敗する", () => {
  assert.equal(assertDistinctNonces("a", "b"), null);
  assert.equal(typeof assertDistinctNonces("a", "a"), "string");
});

test("同じ名前の CSP ヘッダーを連結せず本数どおり数える", () => {
  const values = cspHeaderValues([
    "Content-Security-Policy",
    documentCsp("abc"),
    "X-Frame-Options",
    "DENY",
    "content-security-policy",
    "script-src 'self' 'unsafe-inline'",
  ]);
  assert.deepEqual(values, [
    documentCsp("abc"),
    "script-src 'self' 'unsafe-inline'",
  ]);
  assert.equal(typeof assertDocumentCsp(values, "abc"), "string");
});

test("ワーカーの script-src は self と gstatic だけで unsafe と nonce を持たない", () => {
  assert.equal(assertWorkerCsp([workerCsp]), null);
  assert.equal(
    typeof assertWorkerCsp([
      "script-src 'self' https://www.gstatic.com 'unsafe-inline'",
    ]),
    "string",
  );
  assert.equal(
    typeof assertWorkerCsp([
      "script-src 'self' https://www.gstatic.com 'unsafe-eval'",
    ]),
    "string",
  );
  assert.equal(
    typeof assertWorkerCsp(["script-src 'self' 'nonce-abc'"]),
    "string",
  );
  assert.equal(typeof assertWorkerCsp([]), "string");
});

test("HTML の appVersion と /api/version が一致しなければ失敗する", () => {
  const html = '<script>push("{\\"appVersion\\":\\"v1\\"}")</script>';
  assert.equal(assertAppVersion(html, '{"version":"v1"}'), null);
  for (const [page, body] of [
    [html, '{"version":"v2"}'],
    [html, '{"version":""}'],
    [html, "{}"],
    [html, "<html>"],
    ["<html>v1</html>", '{"version":"v1"}'],
  ]) {
    assert.equal(typeof assertAppVersion(page, body), "string");
  }
});

const documentResponse = (nonce) => ({
  ok: true,
  rawHeaders: ["Content-Security-Policy", documentCsp(nonce)],
  text: `<script nonce="${nonce}">{"appVersion":"v1"}</script>`,
});

test("文書2件、版、両ワーカーを順に検査し理由をまとめる", async () => {
  const worker = {
    ok: true,
    rawHeaders: ["Content-Security-Policy", workerCsp],
  };
  const responses = [
    documentResponse("abc"),
    { ...documentResponse("abc"), text: '<script nonce="xyz">' },
    { ok: true, text: '{"version":"v2"}' },
    worker,
    { ok: true, rawHeaders: [] },
  ];
  const paths = [];
  const reasons = await verifyResponses("http://localhost", async (url) => {
    paths.push(new URL(url).pathname);
    return responses.shift();
  });
  assert.deepEqual(paths, [
    "/",
    "/",
    "/api/version",
    "/sw.js",
    "/firebase-messaging-sw.js",
  ]);
  assert.deepEqual(reasons, [
    'script に応答の nonce が無い: <script nonce="xyz">',
    "2 回の nonce が同じ",
    "HTML の appVersion が /api/version と違う: v1 / v2",
    "ワーカーの CSP が 1 本ではない: 0",
  ]);
});

test("ホーム取得失敗時は両方のステータスを報告し、後続取得を行わない", async () => {
  const responses = [
    { ok: true, status: 200 },
    { ok: false, status: 503 },
  ];
  await assert.rejects(
    verifyResponses("", async () => responses.shift()),
    /ホームの取得に失敗: 200 503/,
  );
});
