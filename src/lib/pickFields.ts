/**
 * 公開する項目だけを指定順に取り出す。
 * 分割代入して返す場合と同じく、未指定の項目も undefined として残す。
 */
export const pickFields = <T extends object, Keys extends readonly (keyof T)[]>(
  source: T,
  ...keys: Keys
): { [K in Keys[number]]: T[K] } =>
  Object.fromEntries(keys.map((key) => [key, source[key]])) as {
    [K in Keys[number]]: T[K];
  };
