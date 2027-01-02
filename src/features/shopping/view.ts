import type { ShoppingItem, Offer, Purchase, ItemKind } from "./types";
import type { ShoppingChange } from "./storage";

export type ShoppingTab = "now" | "repeat" | "wish" | "history";
export const tabFor = (kind: ItemKind): ShoppingTab =>
  kind === "once" ? "now" : kind;

export type Operation =
  | { type: "new"; kind: ItemKind }
  | { type: "edit" | "undo"; item: ShoppingItem }
  | { type: "purchase" | "offer"; item: ShoppingItem; offer?: Offer }
  | { type: "correct"; item: ShoppingItem; purchase: Purchase };

export type Destination = { tab?: ShoppingTab; detail?: string | null };
export type Commit = (
  change: ShoppingChange,
  message: string,
  destination?: Destination,
) => void;

export type ShoppingActions = {
  open: (action: Operation) => void;
  show: (id: string) => void;
  postpone: (item: ShoppingItem) => void;
  reopen: (item: ShoppingItem) => void;
  remove: (item: ShoppingItem) => void;
  removeOffer: (item: ShoppingItem, offer: Offer) => void;
};
