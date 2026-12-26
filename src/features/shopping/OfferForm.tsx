import { useState } from "react";
import { Field, Notes, ShoppingForm, type FormActions } from "./formFields";
import type { Offer, OfferDraft } from "./types";
import { parseYen, productLink } from "./validation";
import texts from "./locales/ja.json";

const t = texts.offer;

export function OfferForm({
  offer,
  onSave,
  onCancel,
  saveError,
}: FormActions<OfferDraft> & { offer?: Offer }) {
  const [product, setProduct] = useState(offer?.product ?? "");
  const [store, setStore] = useState(offer?.store ?? "");
  const [price, setPrice] = useState(String(offer?.amount ?? ""));
  const [link, setLink] = useState(offer?.url ?? "");
  const [note, setNote] = useState(offer?.note ?? "");
  const amount = parseYen(price);
  const url = productLink(link);

  function validate() {
    if (!product.trim()) return t.invalidProduct;
    if (amount === undefined) return texts.purchase.invalidAmount;
    if (url === null) return t.invalidUrl;
  }

  function save() {
    onSave({
      product: product.trim(),
      store: store.trim(),
      amount: amount ?? null,
      url: url ?? "",
      note: note.trim(),
    });
  }

  return (
    <ShoppingForm
      onSubmit={save}
      onCancel={onCancel}
      submit={t.submit}
      validationError={validate()}
      error={saveError}
    >
      <Field label={t.product} value={product} onValue={setProduct} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.store} value={store} onValue={setStore} optional />
        <Field
          label={t.amount}
          inputMode="numeric"
          value={price}
          onValue={setPrice}
          optional
        />
      </div>
      <Field
        label={t.url}
        type="url"
        placeholder="https://"
        value={link}
        onValue={setLink}
        optional
      />
      <Notes value={note} onValue={setNote} placeholder={t.memoExample} />
    </ShoppingForm>
  );
}
