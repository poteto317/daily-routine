import type { Offer, Purchase, ShoppingItem } from "../types";
import type { Schedule } from "../schedule";

export const weekly: Schedule = {
  days: 7,
  due: "2025-01-08",
  automatic: true,
  deferred: false,
};
export const offer: Offer = {
  id: "o",
  product: "やさしい洗剤",
  store: "駅前店",
  amount: 300,
  url: "https://example.com/item",
  note: "1L",
};
export const purchase: Purchase = {
  id: "p",
  date: "2025-01-01",
  name: "洗剤",
  product: offer.product,
  store: offer.store,
  amount: 271,
  kind: "repeat",
  before: { ...weekly, due: "2025-01-01" },
  after: weekly,
};
export const regular: ShoppingItem = {
  id: "i",
  name: "洗剤",
  note: "",
  kind: "repeat",
  schedule: weekly,
  done: false,
  offers: [offer],
  purchases: [purchase],
  updatedAt: 1,
};
