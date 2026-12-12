import fs from "fs";
import path from "path";
import {
  SECURITY_HEADERS,
  WORKER_CONTENT_SECURITY_POLICY,
} from "../securityHeaders";

describe("next.config のセキュリティヘッダー配線（R5b / L-060）", () => {
  const configPath = path.resolve(__dirname, "../../../next.config.ts");

  it("next.config.ts が正本の識別子を headers に渡す", () => {
    const source = fs.readFileSync(configPath, "utf8");
    expect(source).toMatch(
      /import\s*\{[\s\S]*SECURITY_HEADERS[\s\S]*\}\s*from\s*["']\.\/src\/lib\/securityHeaders["']/,
    );
    expect(source).toMatch(
      /import\s*\{[\s\S]*WORKER_CONTENT_SECURITY_POLICY[\s\S]*\}\s*from\s*["']\.\/src\/lib\/securityHeaders["']/,
    );
    expect(source).toMatch(/headers\s*:\s*SECURITY_HEADERS/);
    expect(source).toMatch(/WORKER_CONTENT_SECURITY_POLICY/);
    expect(source).not.toMatch(/default-src/);
    expect(source).not.toMatch(/script-src/);
  });

  it("headers() が静的ヘッダーとワーカー用 CSP を返す", async () => {
    jest.resetModules();
    jest.doMock("workbox-webpack-plugin", () => ({ InjectManifest: class {} }));
    jest.doMock("terser-webpack-plugin", () => class {});
    const mod = (await import("../../../next.config")) as {
      default: {
        headers?: () => Promise<
          { source: string; headers: { key: string; value: string }[] }[]
        >;
      };
    };
    const config = mod.default;
    expect(typeof config.headers).toBe("function");
    const result = await config.headers!();
    expect(result).toEqual([
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Security-Policy",
            value: WORKER_CONTENT_SECURITY_POLICY,
          },
        ],
      },
      {
        source: "/firebase-messaging-sw.js",
        headers: [
          {
            key: "Content-Security-Policy",
            value: WORKER_CONTENT_SECURITY_POLICY,
          },
        ],
      },
    ]);
    expect(
      result[0]?.headers.some(
        (header) => header.key === "Content-Security-Policy",
      ),
    ).toBe(false);
  });
});
