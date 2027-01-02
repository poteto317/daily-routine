/**
 * 「元に戻す」を押した結果。
 * - restored: 元に戻した
 * - superseded: 後から同じ箇所が変わっていたので、そちらを残して何も戻さなかった
 * - failed: 読み書きに失敗した（もう一度押せる）
 * - expired: 利用者が替わったので、何もしなかった
 */
export type UndoResult = "restored" | "superseded" | "failed" | "expired";

type UndoRequest = {
  /** 何を削除したか。例: 「朝食」を削除しました */
  message: string;
  undo: () => UndoResult;
};

/** id は知らせごとに違う番号 */
export type UndoOffer = UndoRequest & { id: number };

let lastId = 0;
let currentOffer: UndoOffer | null = null;
const listeners = new Set<() => void>();

const setOffer = (offer: UndoOffer | null): void => {
  if (currentOffer === offer) return;
  currentOffer = offer;
  listeners.forEach((listener) => listener());
};

/** 元に戻せる操作を知らせる。前の知らせは置き換わる */
export const offerUndo = (request: UndoRequest): void => {
  lastId += 1;
  setOffer({ ...request, id: lastId });
};

/** 知らせを取り下げる。渡したときは、それが今の知らせのときだけ取り下げる */
export const clearUndoOffer = (offer?: UndoOffer): void => {
  if (offer && offer !== currentOffer) return;
  setOffer(null);
};

export const getUndoOffer = (): UndoOffer | null => currentOffer;

export const subscribeUndoOffer = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
