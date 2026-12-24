type Groups<T> = Record<string, T[]>;

// 日付と格納先が異なる既存データもあるため、実際のキーを返す。
export const findGroupedItem = <T extends { id: string }>(
  groups: Groups<T>,
  id: string | undefined,
): { key: string; item: T } | null => {
  for (const [key, items] of Object.entries(groups)) {
    const item = items.find((candidate) => candidate.id === id);
    if (item) return { key, item };
  }
  return null;
};

export const appendGroupedItem = <T>(
  groups: Groups<T>,
  key: string,
  item: T,
): Groups<T> => ({
  ...groups,
  [key]: [...(groups[key] ?? []), item],
});

export const replaceGroupedItem = <T extends { id: string }>(
  groups: Groups<T>,
  key: string,
  updated: T,
): Groups<T> => ({
  ...groups,
  [key]: groups[key].map((item) => (item.id === updated.id ? updated : item)),
});
