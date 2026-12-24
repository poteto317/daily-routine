/** JSONの値が配列以外のオブジェクトかを判定する。各フィールドの検証は呼び出し元で行う。 */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
