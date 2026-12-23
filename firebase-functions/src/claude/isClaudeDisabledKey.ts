/** API キーが Claude を使わない設定（trim して空、または none）かを判定する */
export const isClaudeDisabledKey = (apiKey: string): boolean => {
  const trimmed = apiKey.trim();
  return trimmed.length === 0 || trimmed.toLowerCase() === "none";
};
