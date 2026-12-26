import { useState, type ReactNode } from "react";
import { Field, ShoppingForm, type FormActions } from "./formFields";
import { muted } from "./controls";
import { dateLabel, scheduleLabel, yen } from "./format";
import { afterPurchase } from "./schedule";
import { parseYen, isDay } from "./validation";
import type { ShoppingItem, Offer, Purchase, PurchaseInput } from "./types";
import texts from "./locales/ja.json";

const t = texts.purchase;
type Payment = Pick<Purchase, "amount" | "store">;

type PaymentProps = FormActions<Payment> & {
  initial: Payment;
  header?: ReactNode;
  children?: ReactNode;
  dateError?: string;
  submit: string;
};

function PaymentForm({
  header,
  children,
  initial,
  onSave,
  onCancel,
  saveError,
  dateError,
  submit,
}: PaymentProps) {
  const [amount, setAmount] = useState(String(initial.amount ?? ""));
  const [store, setStore] = useState(initial.store);
  const value = parseYen(amount);
  return (
    <ShoppingForm
      validationError={
        dateError ?? (value === undefined ? t.invalidAmount : undefined)
      }
      onSubmit={() => onSave({ amount: value ?? null, store: store.trim() })}
      onCancel={onCancel}
      submit={submit}
      error={saveError}
    >
      {header}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t.amount}
          value={amount}
          inputMode="numeric"
          onValue={setAmount}
          placeholder={t.amountExample}
          optional
        />
        <Field label={t.store} value={store} onValue={setStore} optional />
      </div>
      {children}
    </ShoppingForm>
  );
}

type PurchaseFormProps = FormActions<PurchaseInput> & {
  item: ShoppingItem;
  offer?: Offer;
  today: string;
};

export function PurchaseForm({
  today,
  item,
  offer,
  onSave,
  ...actions
}: PurchaseFormProps) {
  const [chosenDate, setChosenDate] = useState<string>();
  const [product, setProduct] = useState(offer?.product ?? "");
  const date = chosenDate ?? today;
  const previous = item.purchases[0];
  const valid =
    isDay(date) && date <= today && (!previous || previous.date <= date);
  const next =
    valid && item.schedule
      ? afterPurchase(item.schedule, date, previous?.date)
      : null;
  const reference =
    offer?.amount != null
      ? texts.offer.price + " " + yen(offer.amount)
      : previous?.amount != null
        ? texts.common.lastPrice + " " + yen(previous.amount)
        : "";
  return (
    <PaymentForm
      {...actions}
      submit={t.submit}
      initial={{ amount: null, store: offer?.store ?? "" }}
      dateError={
        valid ? undefined : previous ? t.invalidDate : t.invalidFirstDate
      }
      onSave={(payment) =>
        onSave({ ...payment, date, product: product.trim() })
      }
      header={
        <div className="space-y-2">
          {reference && (
            <p className="font-semibold text-teal-800 dark:text-teal-200">
              {reference}
            </p>
          )}
          <p className={muted}>{t.priceHelp}</p>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t.date}
          value={date}
          type="date"
          min={previous?.date}
          max={today}
          onValue={setChosenDate}
        />
        <Field
          label={texts.offer.product}
          value={product}
          onValue={setProduct}
          optional
        />
      </div>
      {next && (
        <p
          className="rounded-xl bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:bg-teal-950 dark:text-teal-100"
          aria-live="polite"
        >
          {scheduleLabel(next, item.schedule)}
        </p>
      )}
      <p className={muted}>{t.budget}</p>
    </PaymentForm>
  );
}

export function CorrectionForm({
  purchase,
  ...actions
}: FormActions<Payment> & { purchase: Purchase }) {
  return (
    <PaymentForm
      {...actions}
      initial={purchase}
      submit={texts.common.save}
      header={
        <p className={muted + " wrap-anywhere"}>
          {dateLabel(purchase.date)} {purchase.product}
        </p>
      }
    />
  );
}
