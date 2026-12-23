/**
 * @jest-environment node
 */
import { GET, dynamic } from "../route";

describe("GET /api/version", () => {
  const original = process.env.APP_BUILD_ID;

  afterEach(() => {
    if (original === undefined) delete process.env.APP_BUILD_ID;
    else process.env.APP_BUILD_ID = original;
  });

  it("ビルドの ID を返す", async () => {
    process.env.APP_BUILD_ID = "build-1";

    await expect(GET().json()).resolves.toEqual({ version: "build-1" });
  });

  it("ビルド時に作った応答を使う", () => {
    expect(dynamic).toBe("force-static");
  });
});
