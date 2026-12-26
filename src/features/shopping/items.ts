import { generateId } from "@/lib/storage/core";
import type { ItemDraft, OfferDraft, ShoppingItem } from "./types";

export function createItem(draft: ItemDraft): ShoppingItem {
  return {
    ...draft,
    id: generateId("shopping"),
    done: false,
    offers: [],
    purchases: [],
    updatedAt: Date.now(),
  };
}

export const editItem = (
  item: ShoppingItem,
  draft: ItemDraft,
): ShoppingItem => ({
  ...item,
  ...draft,
  done: item.done && item.kind === draft.kind,
});

export const reopen = (item: ShoppingItem): ShoppingItem => ({
  ...item,
  done: false,
});

export function saveOffer(
  item: ShoppingItem,
  draft: OfferDraft,
  id?: string,
): ShoppingItem {
  const offer = { ...draft, id: id ?? generateId("offer") };
  const offers =
    id === undefined
      ? [...item.offers, offer]
      : item.offers.map((current) => (current.id === id ? offer : current));
  return { ...item, offers };
}

export function removeOffer(item: ShoppingItem, id: string): ShoppingItem {
  return { ...item, offers: item.offers.filter((offer) => offer.id !== id) };
}
