import {
  collectEntryInitialFiles,
  isHomeShellAsset,
} from "../swPrecacheFilter";

type ChunkGroupLike = Parameters<typeof collectEntryInitialFiles>[0] extends ReadonlyMap<
  string,
  infer Group
>
  ? Group
  : never;

const group = (
  files: string[],
  auxiliaryFiles: string[] = [],
): ChunkGroupLike => ({
  chunks: [{ files, auxiliaryFiles }],
});

describe("collectEntryInitialFiles", () => {
  it("エントリの初期ファイルと補助ファイルだけを集め、他エントリは含めない", () => {
    const page = group(
      ["static/chunks/app/page-2.js"],
      ["static/media/font-7.woff2"],
    );
    const entrypoints = new Map([
      ["app/page", page],
      ["app/settings", group(["static/chunks/app/settings-9.js"])],
    ]);

    expect(
      [...collectEntryInitialFiles(entrypoints, ["app/page"])].sort(),
    ).toEqual(["static/chunks/app/page-2.js", "static/media/font-7.woff2"]);
  });

  it("要求したエントリが1つでも無いと throw する", () => {
    const entrypoints = new Map([["main-app", group(["static/chunks/m.js"])]]);

    expect(() =>
      collectEntryInitialFiles(entrypoints, ["main-app", "missing"]),
    ).toThrow(/missing/);
  });

  it("全エントリが欠けると throw する（空シェルを黙って通さない）", () => {
    expect(() =>
      collectEntryInitialFiles(new Map(), ["main-app", "app/page"]),
    ).toThrow(/main-app/);
  });
});

describe("isHomeShellAsset", () => {
  const shell = new Set(["static/chunks/main-app-1.js"]);

  it("シェルに含まれるアセット名は真", () => {
    expect(isHomeShellAsset("static/chunks/main-app-1.js", shell)).toBe(true);
  });

  it("シェルに含まれないアセット名は偽", () => {
    expect(isHomeShellAsset("static/chunks/app/stats-9.js", shell)).toBe(false);
  });
});
