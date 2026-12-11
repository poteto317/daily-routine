/**
 * 事前キャッシュに入れるホームのエントリ名（webpack の entrypoints のキー）。
 * Task 1 で実ビルドから確認した値を使う。
 */
export const HOME_ENTRY_NAMES: readonly string[] = [
  "main-app",
  "app/layout",
  "app/page",
];

export type ChunkLike = {
  files: Iterable<string>;
  auxiliaryFiles: Iterable<string>;
};

/** エントリの初期チャンク集合（非同期の子は持たない想定） */
export type ChunkGroupLike = {
  chunks: ChunkLike[];
};

/**
 * 指定したエントリの初期チャンク（files + auxiliaryFiles）だけを集める。
 * 非同期の子は含めない（ホームの遅延ページチャンクを事前キャッシュから外すため）。
 * Task 1 で、ホームの参照チャンクは初期ファイルに全て含まれることを確認済み。
 * 要求した名前のうち1つでも entrypoints に無い場合は throw する（空シェルで黙って通さない）。
 */
export const collectEntryInitialFiles = (
  entrypoints: ReadonlyMap<string, ChunkGroupLike>,
  names: readonly string[],
): Set<string> => {
  const files = new Set<string>();
  const missing: string[] = [];
  for (const name of names) {
    const entry = entrypoints.get(name);
    if (!entry) {
      missing.push(name);
      continue;
    }
    for (const chunk of entry.chunks) {
      for (const file of chunk.files) files.add(file);
      for (const file of chunk.auxiliaryFiles) files.add(file);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `ホームの SW 事前キャッシュ用エントリが見つからない: ${missing.join(", ")}`,
    );
  }
  return files;
};

/** アセット名（webpack の asset.name、`static/...` 形式）がホームのシェルに含まれるか。 */
export const isHomeShellAsset = (
  assetName: string,
  shellFiles: ReadonlySet<string>,
): boolean => shellFiles.has(assetName);
