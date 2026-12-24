const USER_LIMIT = { count: 20, bytes: 50 * 1024 * 1024 };
const GLOBAL_LIMIT = { count: 1000, bytes: 2 * 1024 * 1024 * 1024 };

export type Usage = { count: number; bytes: number };

export const imageUsage = (images: readonly { size: number }[]): Usage => ({
  count: images.length,
  bytes: images.reduce((total, image) => total + image.size, 0),
});
export const addUsage = (a: Usage, b: Usage): Usage => ({
  count: a.count + b.count,
  bytes: a.bytes + b.bytes,
});
export const subtractUsage = (a: Usage, b: Usage): Usage => {
  if (a.count < b.count || a.bytes < b.bytes) {
    throw new Error("Image quota counters are below the reserved usage");
  }
  return { count: a.count - b.count, bytes: a.bytes - b.bytes };
};
const exceeds = (usage: Usage, limit: Usage) =>
  usage.count > limit.count || usage.bytes > limit.bytes;

export const exceedsImageQuota = (user: Usage, global: Usage) =>
  exceeds(user, USER_LIMIT) || exceeds(global, GLOBAL_LIMIT);
