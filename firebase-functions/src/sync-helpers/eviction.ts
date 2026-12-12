/** 利用者ごとに残す端末登録の上限 */
export const MAX_SUBSCRIPTIONS_PER_OWNER = 10;
/** 1 回の登録で削除する件数の上限。大量にある利用者は登録のたびに減っていく */
export const MAX_EVICTIONS_PER_REQUEST = 100;

export type SubscriptionAge<T> = { ref: T; updatedAt: unknown };

const millisOf = (value: unknown): number => {
  const toMillis = (value as { toMillis?: unknown } | null | undefined)
    ?.toMillis;
  // 時刻の無い登録は、最も古いものとして先に削除する
  return typeof toMillis === "function"
    ? (value as { toMillis: () => number }).toMillis()
    : 0;
};

/** 1 件を新しく足しても上限に収まるように、削除する登録を古い順に選ぶ */
export const selectSubscriptionsToEvict = <T>(
  existing: SubscriptionAge<T>[],
): T[] => {
  const excess = existing.length - (MAX_SUBSCRIPTIONS_PER_OWNER - 1);
  if (excess <= 0) return [];
  return [...existing]
    .sort((a, b) => millisOf(a.updatedAt) - millisOf(b.updatedAt))
    .slice(0, Math.min(excess, MAX_EVICTIONS_PER_REQUEST))
    .map(({ ref }) => ref);
};
