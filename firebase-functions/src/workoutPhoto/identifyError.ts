/**
 * Claude による判定の失敗。reason はログに出してよい分類名だけを持つ。
 * callable が Claude SDK を読み込まずに参照できるよう、別のファイルにしている。
 */
export class IdentifyError extends Error {
  constructor(readonly reason: string) {
    super(`写真の判定に失敗しました (${reason})`);
    this.name = "IdentifyError";
  }
}
