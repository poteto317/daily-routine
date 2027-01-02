import { isRecord } from "@/lib/isRecord";

type Identified = Record<string, unknown> & { id: string };

const isIdentified = (value: unknown): value is Identified =>
  isRecord(value) && typeof value.id === "string";

const isIdentifiedList = (value: unknown): value is Identified[] =>
  Array.isArray(value) && value.every(isIdentified);

/** JSON にした値どうしの内容が同じか（キーの順は問わない。値が undefined のキーは無いものとみなす） */
export const isSameJson = (left: unknown, right: unknown): boolean => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => isSameJson(value, right[index]))
    );
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(
    (key) => isSameJson(left[key], right[key]),
  );
};

/** before で手前にあった要素のうち、list に残っている一番近いものの直後。無ければ先頭 */
const findInsertIndex = (
  before: Identified[],
  beforeIndex: number,
  list: Identified[],
): number => {
  for (let index = beforeIndex - 1; index >= 0; index--) {
    const found = list.findIndex(({ id }) => id === before[index].id);
    if (found !== -1) return found + 1;
  }
  return 0;
};

const revertList = (
  before: Identified[],
  after: Identified[],
  current: Identified[],
): Identified[] => {
  const beforeById = new Map(before.map((item) => [item.id, item]));
  const afterById = new Map(after.map((item) => [item.id, item]));

  const result = current
    // 削除のときに足された要素（削除の印など）は、後から変わっていなければ除く
    .filter((item) => {
      const added = afterById.get(item.id);
      return !added || beforeById.has(item.id) || !isSameJson(added, item);
    })
    .map((item) => {
      const previous = beforeById.get(item.id);
      const changed = afterById.get(item.id);
      return previous && changed
        ? (revertChange(previous, changed, item) as Identified)
        : item;
    });

  // before の順に戻すので、先に戻した要素も、次の要素の位置の手がかりになる
  before.forEach((item, index) => {
    if (afterById.has(item.id)) return;
    if (result.some(({ id }) => id === item.id)) return;
    result.splice(findInsertIndex(before, index, result), 0, item);
  });
  return result;
};

/** before にあったキーの、今の値を求める */
const revertValue = (
  before: unknown,
  after: unknown,
  current: unknown,
): unknown => {
  // 同じ日の残りの記録がほかの日へ移り、日付のキーごと消えた場合
  if (current === undefined && Array.isArray(before) && Array.isArray(after)) {
    return revertChange(before, after, []);
  }
  // キーごと消した後に、同じ日の記録が足された場合
  if (after === undefined && Array.isArray(current)) {
    if (Array.isArray(before)) return revertChange(before, [], current);
    // 日誌の旧形式は、1 日 1 件のオブジェクト
    if (isIdentified(before)) return revertChange([before], [], current);
  }
  return revertChange(before, after, current);
};

const revertRecord = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  current: Record<string, unknown>,
): Record<string, unknown> => {
  const keys = new Set([...Object.keys(current), ...Object.keys(before)]);
  return Object.fromEntries(
    [...keys]
      .map((key): [string, unknown] => [
        key,
        revertValue(before[key], after[key], current[key]),
      ])
      .filter(([, value]) => value !== undefined),
  );
};

/**
 * before から after への変更だけを、今の値（current）に逆向きに当てる。
 *
 * 変更の後に行われた追加・編集・並べ替えは残す。同じ箇所が後から変わっていれば、後の変更を優先する。
 * 入力は変えない。
 */
export const revertChange = (
  before: unknown,
  after: unknown,
  current: unknown,
): unknown => {
  if (isSameJson(before, after)) return current;
  if (isSameJson(current, after)) return before;
  if (
    isIdentifiedList(before) &&
    isIdentifiedList(after) &&
    isIdentifiedList(current)
  ) {
    return revertList(before, after, current);
  }
  if (isRecord(before) && isRecord(after) && isRecord(current)) {
    return revertRecord(before, after, current);
  }
  return current;
};
