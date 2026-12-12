/**
 * カテゴリ名の前後空白を取り除く。空なら null。
 */
export const normalizeCategoryName = (name: string): string | null => {
  const trimmed = name.trim();
  return trimmed || null;
};
