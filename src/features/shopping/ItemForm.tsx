import { useState } from "react";
import { addDaysToDateKey } from "@/lib/dateKeyWeek";
import { isDay } from "@/lib/isDay";
import type { ItemDraft, ItemKind, ShoppingItem } from "./types";
import { validDays } from "./validation";
import { Field, Notes, ShoppingForm, type FormActions } from "./formFields";
import { muted } from "./controls";
import texts from "./locales/ja.json";

const kinds: ItemKind[] = ["once", "repeat", "wish"];
const t = texts.item;

function KindPicker({
  value,
  onSelect,
}: {
  value: ItemKind;
  onSelect: (value: ItemKind) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{t.kind}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {kinds.map((kind) => (
          <label key={kind} className="cursor-pointer">
            <input
              type="radio"
              name="kind"
              className="peer sr-only"
              value={kind}
              checked={value === kind}
              onChange={() => onSelect(kind)}
            />
            <span className="flex min-h-11 items-center justify-center rounded-lg text-xs font-semibold text-slate-600 peer-checked:bg-white peer-checked:text-teal-800 peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-teal-600 sm:text-sm dark:text-slate-300 dark:peer-checked:bg-teal-800 dark:peer-checked:text-white">
              {texts.kind[kind]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = FormActions<ItemDraft> & {
  item?: ShoppingItem;
  initialKind?: ItemKind;
  today: string;
};

export function ItemForm({
  item,
  initialKind = "once",
  today,
  onSave,
  onCancel,
  saveError,
}: Props) {
  const original = item?.schedule;
  const [kind, setKind] = useState(item?.kind ?? initialKind);
  const [name, setName] = useState(item?.name ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [interval, setInterval] = useState(String(original?.days ?? 7));
  const [automatic, setAutomatic] = useState(original?.automatic ?? true);
  const [manualDue, setManualDue] = useState<string>();
  const [recalculate, setRecalculate] = useState(false);
  const digits = interval.trim().normalize("NFKC");
  const days = /^\d+$/.test(digits) ? Number(digits) : 0;
  const base = item?.purchases[0]?.date ?? today;
  const proposed =
    !recalculate && original?.days === days
      ? original.due
      : validDays(days) && isDay(base)
        ? addDaysToDateKey(base, days)
        : "";
  const due = manualDue ?? proposed;

  function validate() {
    if (!name.trim()) return t.required;
    if (kind === "repeat") {
      if (!validDays(days)) return t.invalidDays;
      if (!isDay(due)) return t.invalidDue;
    }
  }

  function save() {
    const deferred =
      !!original?.deferred && days === original.days && due === original.due;
    onSave({
      name: name.trim(),
      note: note.trim(),
      kind,
      schedule: kind === "repeat" ? { days, due, automatic, deferred } : null,
    });
  }

  return (
    <ShoppingForm
      onSubmit={save}
      onCancel={onCancel}
      submit={item ? texts.common.save : t.submit}
      validationError={validate()}
      error={saveError}
    >
      <Field
        label={t.name}
        value={name}
        onValue={setName}
        placeholder={t.nameExample}
      />
      <KindPicker value={kind} onSelect={setKind} />
      {kind === "wish" && <p className={muted}>{t.wishHelp}</p>}
      {kind === "repeat" && (
        <div className="space-y-4 rounded-xl bg-teal-50/70 p-3 sm:p-4 dark:bg-teal-950">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t.days}
              inputMode="numeric"
              value={interval}
              onValue={setInterval}
            />
            <div className="min-w-0">
              <Field
                label={t.due}
                type="date"
                value={due}
                onValue={setManualDue}
              />
              {manualDue !== undefined && (
                <button
                  className="mt-1 py-1.5 text-sm text-teal-800 underline underline-offset-4 dark:text-teal-200"
                  type="button"
                  onClick={() => {
                    setManualDue(undefined);
                    setRecalculate(true);
                  }}
                >
                  {t.resetDue}
                </button>
              )}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-teal-700"
              checked={automatic}
              onChange={(e) => setAutomatic(e.target.checked)}
            />
            {t.auto}
          </label>
          <p className={muted}>{automatic ? t.autoHelp : t.fixedHelp}</p>
        </div>
      )}
      <Notes value={note} onValue={setNote} placeholder={t.memoExample} />
    </ShoppingForm>
  );
}
