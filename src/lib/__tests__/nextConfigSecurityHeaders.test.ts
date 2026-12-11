import fs from "fs";
import path from "path";
import { SECURITY_HEADERS } from "../securityHeaders";

describe("next.config のセキュリティヘッダー配線（R5b / L-060）", () => {
  const configPath = path.resolve(__dirname, "../../../next.config.ts");

  it("next.config.ts が SECURITY_HEADERS 識別子を headers に渡す", () => {
    const source = fs.readFileSync(configPath, "utf8");
    expect(source).toMatch(
      /import\s*\{\s*SECURITY_HEADERS\s*\}\s*from\s*["']\.\/src\/lib\/securityHeaders["']/,
    );
    expect(source).toMatch(/headers\s*:\s*SECURITY_HEADERS/);
    // 未使用 import＋別リテラルを拒否: headers 配列リテラル直書きが無いこと
    expect(source).not.toMatch(/headers\s*:\s*\[\s*\{\s*key\s*:/);
  });

  it("headers() が /:path* に SECURITY_HEADERS 全件を返す", async () => {
    jest.resetModules();
    jest.doMock("workbox-webpack-plugin", () => ({ InjectManifest: class {} }));
    jest.doMock("terser-webpack-plugin", () => class {});
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("../../../next.config") as {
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
    ]);
  });
});
