import { isRecord } from "@/lib/isRecord";
import { DATA_TRANSFER_ERROR_MESSAGES } from "./errorMessages";

/** エクスポート・インポートで読み書きする JSON の中身 */
export type TransferPayload = Record<string, unknown>;

/**
 * payload の 1 項目。検証と保存を分けて持つ。
 *
 * 分けるのは、書き込む前に全項目を検証しきるため。書きながら検証すると、
 * 途中で形の誤りに当たったときに、それより前の項目だけが置き換わった
 * 中途半端な状態が残る。
 */
export type TransferField = {
  key: string;
  /** payload にこの項目の値が入っているか */
  hasValue: (payload: TransferPayload) => boolean;
  /** 形が期待どおりか確かめる。誤っていれば例外を投げる */
  validate: (payload: TransferPayload) => void;
  /** payload に値があれば保存する */
  restore: (payload: TransferPayload) => void;
};

/**
 * 取り込む対象かどうか。
 *
 * 旧バージョンで書き出したファイルには新しい項目のキーが存在しない。
 * 無い項目を既定値で上書きすると、手元のデータを消してしまう。
 *
 * truthy 判定を使わないのは、`false` や `0` や空文字といった正当な値を
 * 取りこぼさないため。「無い」は `undefined` と `null` だけを指す。
 */
const isPresent = (value: unknown): boolean =>
  value !== undefined && value !== null;

const createTransferField = <T>(
  key: string,
  save: (value: T) => void,
  validateValue?: (value: unknown) => void,
): TransferField => ({
  key,
  hasValue: (payload) => isPresent(payload[key]),
  validate: (payload) => {
    if (!validateValue) return;
    const value = payload[key];
    if (isPresent(value)) validateValue(value);
  },
  restore: (payload) => {
    const value = payload[key];
    if (!isPresent(value)) return;
    save(value as T);
  },
});

/** 項目全体（IDの重複など）を検査し、キーがある場合は null も検証する。 */
export const checkedField = <T>(
  key: string,
  save: (value: T) => void,
  valid: (value: unknown) => value is T,
): TransferField => ({
  key,
  hasValue: (payload) => Object.hasOwn(payload, key),
  validate: (payload) => {
    if (Object.hasOwn(payload, key) && !valid(payload[key]))
      throw new Error(DATA_TRANSFER_ERROR_MESSAGES.invalidFieldFormat(key));
  },
  restore: (payload) => {
    if (Object.hasOwn(payload, key)) save(payload[key] as T);
  },
});

/** 形を問わずそのまま保存する項目 */
export const anyField = <T>(
  key: string,
  save: (value: T) => void,
): TransferField => createTransferField(key, save);

type ArrayFieldOptions = {
  /**
   * 要素ごとの検証。渡すと、条件を満たさない要素が1つでもあれば取り込みを断る。
   *
   * 配列かどうかだけを見ていると、形の壊れた記録がそのまま保存され、
   * あとで一覧を組み立てる箇所で例外になる。取り込む時点で気付けるようにする。
   */
  isValidItem?: (item: unknown) => boolean;
};

/** 配列であることを確かめてから保存する項目 */
export const arrayField = <T>(
  key: string,
  save: (value: T[]) => void,
  errorMessage = DATA_TRANSFER_ERROR_MESSAGES.invalidFieldFormat(key),
  options: ArrayFieldOptions = {},
): TransferField =>
  createTransferField(key, save, (value) => {
    if (!Array.isArray(value)) throw new Error(errorMessage);

    const { isValidItem } = options;
    if (isValidItem && !value.every(isValidItem)) {
      throw new Error(errorMessage);
    }
  });

/**
 * 配列でないオブジェクトであることを確かめてから保存する項目。
 *
 * 配列を弾くのは、月をキーにした履歴のような形を期待する項目に配列が入ると、
 * 壊れた形のまま保存されてしまうため。
 */
export const objectField = <T>(
  key: string,
  save: (value: T) => void,
  errorMessage = DATA_TRANSFER_ERROR_MESSAGES.invalidFieldFormat(key),
): TransferField =>
  createTransferField(key, save, (value) => {
    if (!isRecord(value)) {
      throw new Error(errorMessage);
    }
  });
