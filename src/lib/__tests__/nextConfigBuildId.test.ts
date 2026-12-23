/**
 * @jest-environment node
 */
import nextConfig from "../../../next.config";

jest.mock("workbox-webpack-plugin", () => ({ InjectManifest: jest.fn() }));
jest.mock("terser-webpack-plugin", () => jest.fn());

class DefinePlugin {
  constructor(readonly definitions: Record<string, string>) {}
}

const definitionsFor = (isServer: boolean) => {
  const config = { plugins: [] as unknown[] };
  // dev にして、対象外の Service Worker の生成を除く
  nextConfig.webpack!(config, {
    isServer,
    dev: true,
    buildId: "build-1",
    webpack: { DefinePlugin },
  } as unknown as Parameters<NonNullable<typeof nextConfig.webpack>>[1]);
  return config.plugins
    .filter((plugin) => plugin instanceof DefinePlugin)
    .map((plugin) => plugin.definitions);
};

describe("next.config のビルド ID（#133）", () => {
  it("ビルドごとに違う ID を作る", async () => {
    const first = await nextConfig.generateBuildId!();
    const second = await nextConfig.generateBuildId!();

    expect(first).toBeTruthy();
    expect(first).not.toBe(second);
  });

  it("サーバー側のコードに ID を埋め込む", () => {
    expect(definitionsFor(true)).toEqual([
      { "process.env.APP_BUILD_ID": '"build-1"' },
    ]);
  });

  it("ブラウザ側のファイル名が毎回変わらないよう、ブラウザ側には埋め込まない", () => {
    expect(definitionsFor(false)).toEqual([]);
  });
});
