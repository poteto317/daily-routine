/**
 * ゼロ幅スペース（U+200B）。
 * 文字列リテラルに直接埋め込むと差分レビュー・検索・コピー&ペーストで破損し得るため、
 * 必ずこの定数経由で参照する。
 */
export const ZERO_WIDTH_SPACE = "\u200B";

/** かんばんアイテム本文内で @ メンションが通知スパムにならないようゼロ幅スペースを挿入する */
export const sanitizeMention = (text: string): string =>
  text.replace(/@/g, `@${ZERO_WIDTH_SPACE}`);

/** サロゲートペアを途中で切らないよう、コードポイント単位で切り詰める */
export const truncateCodePoints = (text: string, maxLength: number): string => {
  const codePoints = Array.from(text);
  return codePoints.length <= maxLength
    ? text
    : codePoints.slice(0, maxLength).join("");
};
