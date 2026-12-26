import { useState, type ReactNode } from "react";
import { isDay } from "@/lib/isDay";
import { Field, ShoppingForm, type FormActions } from "./formFields";
import type { PaymentChoice } from "./purchaseExpense";
import { PurchaseBudget, usePurchaseBudget } from "./PurchaseBudget";
import { muted } from "./controls";
import { dateLabel, scheduleLabel, yen } from "./format";
import { afterPurchase } from "./schedule";
import { parseYen } from "./validation";
import type { ShoppingItem, Offer, Purchase, PurchaseInput } from "./types";
import texts from "./locales/ja.json";

const t = texts.purchase;
type Payment = Pick<Purchase, "amount" | "store">;

type PaymentActions<T> = Omit<FormActions<T>, "onSave"> & {
  onSave: (value: T, choice?: PaymentChoice) => void;
};
type PaymentProps = PaymentActions<Payment> & {
  date: string;
  previous?: Purchase;
  initial: Payment;
  header?: ReactNode;
  children?: ReactNode;
  dateError?: string;
  submit: string;
};

function PaymentForm({
  date,
  previous,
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
  const budget = usePurchaseBudget(date, value ?? null, previous);
  return (
    <ShoppingForm
      validationError={
        dateError ?? (value === undefined ? t.invalidAmount : budget.error)
      }
      onSubmit={() => {
        const payment = { amount: value ?? null, store: store.trim() };
        if (budget.choice) onSave(payment, budget.choice);
        else onSave(payment);
      }}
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
      {value !== undefined && !dateError && <PurchaseBudget budget={budget} />}
    </ShoppingForm>
  );
}

type PurchaseFormProps = PaymentActions<PurchaseInput> & {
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
      date={date}
      submit={t.submit}
      initial={{ amount: null, store: offer?.store ?? "" }}
      dateError={
        valid ? undefined : previous ? t.invalidDate : t.invalidFirstDate
      }
      onSave={(payment, choice) =>
        onSave({ ...payment, date, product: product.trim() }, choice)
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
    </PaymentForm>
  );
}

export function CorrectionForm({
  purchase,
  ...actions
}: PaymentActions<Payment> & { purchase: Purchase }) {
  return (
    <PaymentForm
      {...actions}
      date={purchase.date}
      previous={purchase}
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
