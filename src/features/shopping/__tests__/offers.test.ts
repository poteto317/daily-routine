import { saveOffer, removeOffer } from "../items";
import { regular, offer } from "../__fixtures__/shopping";

const draft = {
  product: "液体洗剤",
  store: "本店",
  amount: 329,
  note: "予備",
  url: "",
};

it("新規の製品候補に別々のIDを割り当て、製品の編集ではIDと順序を保つ", () => {
  const first = saveOffer(regular, draft);
  const second = saveOffer(first, draft);
  const [original, added, another] = second.offers;
  expect(added.id).toBeTruthy();
  expect(added.id).not.toBe(another.id);
  expect(original).toBe(offer);
  const updated = saveOffer(second, { ...draft, amount: 0 }, added.id);
  expect(updated.offers).toEqual([offer, { ...added, amount: 0 }, another]);
  expect(second.offers[1].amount).toBe(329);
  expect(regular.offers).toEqual([offer]);
  expect(updated.purchases).toBe(regular.purchases);
});

it("削除するのは選んだ候補だけで、過去の購入価格は変わらない", () => {
  const item = saveOffer(regular, draft);
  const edited = saveOffer(item, draft, offer.id);
  const removed = removeOffer(edited, offer.id);
  expect(removed.offers).toEqual([item.offers[1]]);
  expect(removed.purchases).toBe(regular.purchases);
  expect(removed.purchases[0].amount).toBe(271);
});
