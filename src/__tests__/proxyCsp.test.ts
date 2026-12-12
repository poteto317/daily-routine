/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { buildContentSecurityPolicy } from "../lib/securityHeaders";
import { config, proxy } from "../proxy";

const proxyPath = path.resolve(__dirname, "../proxy.ts");

const scriptSrcOf = (csp: string): string => {
  const part = csp
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("script-src "));
  if (!part) {
    throw new Error("script-src が無い");
  }
  return part.slice("script-src ".length);
};

const nonceOf = (csp: string): string => {
  const match = scriptSrcOf(csp).match(/'nonce-([^']+)'/);
  if (!match?.[1]) {
    throw new Error("nonce が無い");
  }
  return match[1];
};

describe("proxy の CSP（#78）", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  const setNodeEnv = (value: string | undefined) => {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, "NODE_ENV");
      return;
    }
    Object.defineProperty(process.env, "NODE_ENV", {
      value,
      configurable: true,
    });
  };

  afterEach(() => {
    setNodeEnv(originalNodeEnv);
  });

  it("応答の CSP が取り出した nonce の文書用ポリシーと一致し、unsafe を含まない", () => {
    const response = proxy(new NextRequest("http://localhost/"));
    const csp = response.headers.get("Content-Security-Policy");
    expect(csp).toBeTruthy();
    const nonce = nonceOf(csp!);
    expect(csp).toBe(
      buildContentSecurityPolicy(nonce, { allowUnsafeEval: false }),
    );
    const scriptSrc = scriptSrcOf(csp!);
    expect(scriptSrc).not.toContain("unsafe-inline");
    expect(scriptSrc).not.toContain("unsafe-eval");
  });

  it("2 回呼ぶと nonce が異なる", () => {
    const first = proxy(new NextRequest("http://localhost/"));
    const second = proxy(new NextRequest("http://localhost/"));
    const firstNonce = nonceOf(first.headers.get("Content-Security-Policy")!);
    const secondNonce = nonceOf(second.headers.get("Content-Security-Policy")!);
    expect(firstNonce).not.toBe(secondNonce);
  });

  it("development のときだけ unsafe-eval を付け、それ以外では付けない", () => {
    const cases: { env: string | undefined; allow: boolean }[] = [
      { env: "development", allow: true },
      { env: "production", allow: false },
      { env: "test", allow: false },
      { env: "staging", allow: false },
      { env: "Development", allow: false },
      { env: undefined, allow: false },
    ];
    for (const item of cases) {
      setNodeEnv(item.env);
      const response = proxy(new NextRequest("http://localhost/"));
      const csp = response.headers.get("Content-Security-Policy")!;
      const nonce = nonceOf(csp);
      expect(csp).toBe(
        buildContentSecurityPolicy(nonce, { allowUnsafeEval: item.allow }),
      );
      expect(scriptSrcOf(csp).includes("unsafe-eval")).toBe(item.allow);
    }
  });

  it("matcher が静的ファイルとワーカーと prefetch を除外する", () => {
    const matcher = config.matcher;
    expect(Array.isArray(matcher)).toBe(true);
    const entry = matcher[0];
    expect(entry.source).toContain("_next/static");
    expect(entry.source).toContain("_next/image");
    expect(entry.source).toContain("favicon.ico");
    expect(entry.source).toContain("sw.js");
    expect(entry.source).toContain("firebase-messaging-sw.js");
    expect(entry.missing).toEqual([
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ]);
  });

  it("proxy が組み立て関数を使い、リクエストと応答の両方へ CSP と x-nonce を載せる", () => {
    const source = fs.readFileSync(proxyPath, "utf8");
    expect(source).toMatch(
      /import\s*\{\s*buildContentSecurityPolicy\s*\}\s*from\s*["']\.\/lib\/securityHeaders["']/,
    );
    expect(source).toMatch(/buildContentSecurityPolicy\s*\(/);
    expect(source).not.toMatch(/default-src/);
    expect(source).not.toMatch(/script-src/);
    expect(source).toMatch(
      /requestHeaders\.set\(\s*["']x-nonce["']\s*,\s*nonce\s*\)/,
    );
    expect(source).toMatch(
      /requestHeaders\.set\(\s*["']Content-Security-Policy["']\s*,\s*csp\s*\)/,
    );
    expect(source).toMatch(
      /NextResponse\.next\(\s*\{\s*request:\s*\{\s*headers:\s*requestHeaders\s*,?\s*\}\s*,?\s*\}\s*\)/,
    );
    expect(source).toMatch(
      /response\.headers\.set\(\s*["']Content-Security-Policy["']\s*,\s*csp\s*\)/,
    );
  });
});
