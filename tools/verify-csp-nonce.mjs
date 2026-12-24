// 本番相当の応答で、文書の script-src が nonce ベースかを確かめる（カード #78）。
// 同じサーバーで、HTML に入る版と /api/version の版が一致するかも確かめる（カード #133）。
// 使い方: npm run build の後に `node tools/verify-csp-nonce.mjs`
// 前提: next start できる production build がある
// 出力: 合格なら 0、不合格なら 1 で終わる。
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { pathToFileURL } from "node:url";

const scriptSrcOf = (csp) => {
  const part = csp
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("script-src "));
  return part ? part.slice("script-src ".length) : null;
};

const nonceOf = (csp) => {
  const scriptSrc = scriptSrcOf(csp);
  const match = scriptSrc?.match(/'nonce-([^']+)'/);
  return match?.[1] ?? null;
};

export const assertDocumentCsp = (cspHeaders, nonce) => {
  if (cspHeaders.length !== 1) {
    return `文書の CSP が 1 本ではない: ${cspHeaders.length}`;
  }
  const csp = cspHeaders[0];
  const scriptSrc = scriptSrcOf(csp);
  if (!scriptSrc) {
    return "文書の script-src が無い";
  }
  if (!scriptSrc.includes(`'nonce-${nonce}'`)) {
    return "文書の script-src に応答の nonce が無い";
  }
  if (!scriptSrc.includes("'strict-dynamic'")) {
    return "文書の script-src に strict-dynamic が無い";
  }
  if (scriptSrc.includes("unsafe-inline")) {
    return "文書の script-src に unsafe-inline がある";
  }
  if (scriptSrc.includes("unsafe-eval")) {
    return "文書の script-src に unsafe-eval がある";
  }
  return null;
};

export const assertHtmlScriptNonces = (html, nonce) => {
  const tags = html.match(/<script\b[^>]*>/gi) ?? [];
  if (tags.length === 0) {
    return "HTML に script が無い";
  }
  for (const tag of tags) {
    const match = tag.match(/\bnonce=(["'])(.*?)\1/i);
    if (!match || match[2] !== nonce) {
      return `script に応答の nonce が無い: ${tag}`;
    }
  }
  return null;
};

export const assertDistinctNonces = (first, second) => {
  if (!first || !second) {
    return "nonce が空";
  }
  if (first === second) {
    return "2 回の nonce が同じ";
  }
  return null;
};

export const assertWorkerCsp = (cspHeaders) => {
  if (cspHeaders.length !== 1) {
    return `ワーカーの CSP が 1 本ではない: ${cspHeaders.length}`;
  }
  const scriptSrc = scriptSrcOf(cspHeaders[0]);
  if (scriptSrc !== "'self' https://www.gstatic.com") {
    return `ワーカーの script-src が期待と違う: ${scriptSrc}`;
  }
  if (
    scriptSrc.includes("unsafe-inline") ||
    scriptSrc.includes("unsafe-eval") ||
    scriptSrc.includes("nonce-")
  ) {
    return "ワーカーの script-src に unsafe または nonce がある";
  }
  return null;
};

/** 食い違うと、新しい版の知らせが出なくなるか、出続ける */
export const assertAppVersion = (html, versionBody) => {
  let version;
  try {
    version = JSON.parse(versionBody).version;
  } catch {
    return "/api/version の応答が JSON ではない";
  }
  if (typeof version !== "string" || version === "") {
    return "/api/version の version が空";
  }
  // HTML の中の RSC のデータは、引用符が \" にエスケープされている
  const match = html.match(/appVersion\\?":\\?"([^"\\]*)/);
  if (match?.[1] !== version) {
    return `HTML の appVersion が /api/version と違う: ${match?.[1]} / ${version}`;
  }
  return null;
};

export const cspHeaderValues = (rawHeaders) => {
  const values = [];
  for (let index = 0; index < rawHeaders.length; index += 2) {
    if (String(rawHeaders[index]).toLowerCase() === "content-security-policy") {
      values.push(String(rawHeaders[index + 1] ?? ""));
    }
  }
  return values;
};

const request = (url) =>
  new Promise((resolve, reject) => {
    http
      .get(url, (response) => {
        const chunks = [];
        response.on("data", (chunk) => {
          chunks.push(chunk);
        });
        response.on("end", () => {
          const status = response.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            rawHeaders: response.rawHeaders,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      })
      .on("error", reject);
  });

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => {
        if (error) reject(error);
        else resolve(port);
      });
    });
    server.on("error", reject);
  });

const waitForHome = async (origin) => {
  const deadline = Date.now() + 60_000;
  let lastError = "起動待ち";
  while (Date.now() < deadline) {
    try {
      const response = await request(`${origin}/`);
      if (response.ok) {
        return;
      }
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`next start が応答しない: ${lastError}`);
};

const fail = (reason) => {
  console.error(reason);
  process.exitCode = 1;
};

const documentPolicy = ({ rawHeaders }) => {
  const headers = cspHeaderValues(rawHeaders);
  return { headers, nonce: headers[0] ? nonceOf(headers[0]) : null };
};

const checkDocuments = (first, second) => {
  const a = documentPolicy(first);
  const b = documentPolicy(second);
  return [
    assertDocumentCsp(a.headers, a.nonce ?? ""),
    assertDocumentCsp(b.headers, b.nonce ?? ""),
    assertHtmlScriptNonces(first.text, a.nonce ?? ""),
    assertHtmlScriptNonces(second.text, b.nonce ?? ""),
    assertDistinctNonces(a.nonce, b.nonce),
  ];
};

export const verifyResponses = async (origin, get = request) => {
  const first = await get(`${origin}/`);
  const second = await get(`${origin}/`);
  if (!first.ok || !second.ok) {
    throw new Error(`ホームの取得に失敗: ${first.status} ${second.status}`);
  }
  const checks = checkDocuments(first, second);
  const version = await get(`${origin}/api/version`);
  if (!version.ok) {
    throw new Error(`/api/version の取得に失敗: ${version.status}`);
  }
  checks.push(assertAppVersion(first.text, version.text));
  for (const path of ["/sw.js", "/firebase-messaging-sw.js"]) {
    const worker = await get(`${origin}${path}`);
    if (!worker.ok) {
      throw new Error(`${path} の取得に失敗: ${worker.status}`);
    }
    checks.push(assertWorkerCsp(cspHeaderValues(worker.rawHeaders)));
  }
  return checks.filter((reason) => reason !== null);
};

const main = async () => {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(
    process.execPath,
    ["./node_modules/next/dist/bin/next", "start", "-p", String(port)],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    output += chunk.toString();
  });

  try {
    await waitForHome(origin);
    const reasons = await verifyResponses(origin);
    if (reasons.length > 0) {
      fail(reasons.join("\n"));
      return;
    }
    console.log("合格");
  } catch (error) {
    fail(
      `${error instanceof Error ? error.message : String(error)}\n${output}`,
    );
  } finally {
    child.kill("SIGTERM");
  }
};

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  await main();
}
