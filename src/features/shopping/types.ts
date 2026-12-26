import type { Schedule } from "./schedule";

export type ItemKind = "once" | "repeat" | "wish";

export type ItemDraft = {
  name: string;
  note: string;
  kind: ItemKind;
  schedule: Schedule | null;
};

type Product = { product: string; store: string; amount: number | null };
export type OfferDraft = Product & { url: string; note: string };
export type Offer = OfferDraft & { id: string };
export type PurchaseInput = Product & { date: string };

export type Purchase = PurchaseInput & {
  id: string;
  name: string;
  kind: ItemKind;
  before: Schedule | null;
  after: Schedule | null;
};

export type ShoppingItem = ItemDraft & {
  id: string;
  done: boolean;
  offers: Offer[];
  purchases: Purchase[];
  updatedAt: number;
};
