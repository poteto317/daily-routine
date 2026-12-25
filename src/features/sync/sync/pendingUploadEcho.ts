/*
 * 購読にまだ届いていないアップロードの控え。
 *
 * users/{uid} は変更の検知のために購読しており、通常の読み取りは購読が最後に受け取った内容を返す。
 * トランザクションの書き込みは端末のキャッシュに反映されないので、購読に届くまでは、
 * アップロードの前の内容が返る。それを端末に書き戻さないよう、読む側が控えと比べる。
 */
let pendingEcho: { userId: string; lastModified: number } | null = null;

/** アップロードの書き込みを始める前に呼ぶ。確定の応答より先に購読へ届くことがあるため */
export const expectUploadEcho = (
  userId: string,
  lastModified: number,
): void => {
  pendingEcho = { userId, lastModified };
};

/** 購読に届いた内容の更新時刻を伝える。控えたアップロードなら、控えを消す */
export const acknowledgeUploadEcho = (lastModified: number): void => {
  if (pendingEcho?.lastModified === lastModified) pendingEcho = null;
};

/** 読んだ内容が、控えたアップロードを反映していないかもしれないか */
export const isUploadEchoMissing = (
  userId: string,
  lastModified: number,
): boolean =>
  pendingEcho !== null &&
  pendingEcho.userId === userId &&
  pendingEcho.lastModified !== lastModified;

/** テスト用 */
export const resetUploadEchoForTests = (): void => {
  pendingEcho = null;
};
