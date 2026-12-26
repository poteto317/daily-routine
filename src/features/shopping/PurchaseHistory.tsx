import type { ShoppingItem, Purchase } from "./types";
import type { Operation } from "./view";
import { dateLabel, yen } from "./format";
import { Button, muted, panel } from "./controls";
import { ShopIcon } from "./ShopIcon";
import { priceSummary } from "./purchases";
import texts from "./locales/ja.json";

const t = texts.detail;

function PurchaseLine({
  entry,
  showName = false,
}: {
  entry: Purchase;
  showName?: boolean;
}) {
  const details = [entry.product, entry.store].filter(Boolean).join(" ・ ");
  return (
    <span className="flex min-w-0 grow flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <span className="min-w-0 wrap-anywhere">
        {showName && (
          <span className="mb-0.5 block font-semibold">{entry.name}</span>
        )}
        <span className={muted + " block"}>{dateLabel(entry.date)}</span>
        {details && <span className={muted + " block"}>{details}</span>}
      </span>
      <span className="min-w-0 font-semibold wrap-anywhere tabular-nums">
        {yen(entry.amount)}
      </span>
    </span>
  );
}

export function PurchaseHistory({
  items,
  onShow,
}: {
  items: ShoppingItem[];
  onShow: (id: string) => void;
}) {
  const rows = items
    .flatMap((item) => item.purchases.map((entry) => ({ id: item.id, entry })))
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  return (
    <ul
      aria-label={t.history}
      className={panel + " divide-y divide-slate-100 dark:divide-slate-700"}
    >
      {rows.map(({ id, entry }) => (
        <li key={entry.id}>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-xl p-4 text-left hover:bg-teal-50 dark:hover:bg-teal-950"
            onClick={() => onShow(id)}
            aria-label={[
              entry.name + texts.page.details,
              dateLabel(entry.date),
              yen(entry.amount),
            ].join(" ")}
          >
            <PurchaseLine entry={entry} showName />
            <ShopIcon
              name="next"
              className="size-4 text-slate-500 dark:text-slate-400"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ItemHistory({
  item,
  open,
}: {
  item: ShoppingItem;
  open: (action: Operation) => void;
}) {
  const summary = priceSummary(item.purchases);
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-bold">{t.history}</h3>
      {summary && (
        <div className="rounded-2xl bg-teal-50 p-4 text-teal-950 dark:bg-teal-950 dark:text-teal-50">
          <dl className="grid grid-cols-3 gap-2">
            {(["latest", "lowest", "average"] as const).map((key) => (
              <div key={key}>
                <dt className="text-xs font-medium">{t[key]}</dt>
                <dd className="mt-1 text-base font-bold wrap-anywhere tabular-nums sm:text-xl">
                  {yen(key === "lowest" ? summary.min : summary[key])}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs">{t.priceBasis}</p>
        </div>
      )}
      {!item.purchases.length ? (
        <p className={muted}>{t.emptyHistory}</p>
      ) : (
        <>
          <ul
            className={
              panel + " divide-y divide-slate-100 dark:divide-slate-700"
            }
          >
            {item.purchases.map((entry) => (
              <li key={entry.id} className="p-4 pb-1">
                <PurchaseLine entry={entry} />
                <div className="flex justify-end">
                  <Button
                    tone="plain"
                    onClick={() =>
                      open({ type: "correct", item, purchase: entry })
                    }
                  >
                    {t.correct}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Button tone="plain" onClick={() => open({ type: "undo", item })}>
            {t.undo}
          </Button>
        </>
      )}
    </section>
  );
}
