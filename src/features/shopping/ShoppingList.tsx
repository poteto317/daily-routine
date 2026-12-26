import type { ShoppingItem } from "./types";
import type { ShoppingActions, ShoppingTab } from "./view";
import { daysBetween, isSuggested } from "./schedule";
import { dateLabel, yen } from "./format";
import { Button, muted, panel } from "./controls";
import { ShopIcon } from "./ShopIcon";
import { PurchaseHistory } from "./PurchaseHistory";
import texts from "./locales/ja.json";

const { tabs, list: t, page, empty } = texts;
const icons = {
  now: "basket",
  repeat: "repeat",
  wish: "wish",
  history: "history",
} as const;
const order: ShoppingTab[] = ["now", "repeat", "wish", "history"];

export function ShoppingTabs({
  tab,
  onSelect,
}: {
  tab: ShoppingTab;
  onSelect: (tab: ShoppingTab) => void;
}) {
  return (
    <nav
      aria-label={page.tabGroup}
      className="mb-5 grid grid-cols-4 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1 dark:border-slate-700 dark:bg-slate-800"
    >
      {order.map((key) => (
        <button
          type="button"
          key={key}
          onClick={() => onSelect(key)}
          aria-pressed={key === tab}
          className="flex min-h-15 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold text-slate-600 transition-colors hover:text-teal-800 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm sm:min-h-12 sm:flex-row sm:gap-2 sm:text-sm dark:text-slate-300 dark:aria-pressed:bg-teal-800 dark:aria-pressed:text-white"
        >
          <ShopIcon name={icons[key]} />
          {tabs[key]}
        </button>
      ))}
    </nav>
  );
}

function timing(due: string, today: string) {
  const days = daysBetween(today, due);
  if (days < 0) return -days + t.overdue;
  if (!days) return t.today;
  return days === 1 ? t.tomorrow : days + t.remaining;
}

function ItemFacts({ item }: { item: ShoppingItem }) {
  const { schedule, offers, purchases } = item;
  const last = purchases[0];
  const prices = offers.map((o) => o.amount).filter((n) => n !== null);
  const minimum = prices.length
    ? prices.reduce((a, b) => Math.min(a, b))
    : null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-slate-600 sm:text-sm dark:text-slate-300">
      {schedule && (
        <>
          <span>{dateLabel(schedule.due)}</span>
          <span>
            {schedule.days + texts.common.days}・
            {schedule.automatic ? t.auto : t.fixed}
          </span>
          {schedule.deferred && <span>{t.deferred}</span>}
        </>
      )}
      {item.kind === "wish" && (
        <>
          <span>
            {offers.length
              ? t.candidate + " " + offers.length + t.candidateUnit
              : t.wishHint}
          </span>
          {minimum !== null && (
            <span>
              {yen(minimum)}
              {prices.length > 1 ? t.priceFrom : ""}
            </span>
          )}
        </>
      )}
      {last && last.amount !== null && (
        <span>
          {texts.common.lastPrice} {yen(last.amount)}
        </span>
      )}
    </span>
  );
}

type RowProps = { item: ShoppingItem; today: string; actions: ShoppingActions };

export function BuyButtons({ item, today, actions }: RowProps) {
  if (item.done)
    return (
      <Button tone="soft" onClick={() => actions.reopen(item)}>
        <ShopIcon name="repeat" />
        {texts.detail.reopen}
      </Button>
    );
  return (
    <>
      <Button
        tone="primary"
        onClick={() => actions.open({ type: "purchase", item })}
      >
        <ShopIcon name="check" className="size-4" />
        {page.buy}
      </Button>
      {item.schedule && isSuggested(item.schedule, today) && (
        <Button onClick={() => actions.postpone(item)}>{page.defer}</Button>
      )}
    </>
  );
}

function ItemRow({ item, today, actions }: RowProps) {
  const suggested = item.schedule && isSuggested(item.schedule, today);
  return (
    <li
      className={
        item.kind === "once"
          ? "flex items-center gap-2 px-4 py-2"
          : "flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:gap-3 sm:px-5"
      }
    >
      <button
        type="button"
        aria-label={item.name + page.details}
        onClick={() => actions.show(item.id)}
        className="group flex min-h-12 min-w-0 grow items-center justify-between gap-1 rounded-lg text-left"
      >
        <span className="min-w-0 grow wrap-anywhere">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold group-hover:text-teal-700 dark:group-hover:text-teal-300">
              {item.name}
            </span>
            {suggested && item.schedule && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                {timing(item.schedule.due, today)}
              </span>
            )}
          </span>
          <ItemFacts item={item} />
          {item.note && (
            <span className="mt-1 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">
              {item.note}
            </span>
          )}
        </span>
        <ShopIcon
          name="next"
          className="size-4 text-slate-500 dark:text-slate-400"
        />
      </button>
      {item.kind !== "wish" && (
        <div className="flex shrink-0 flex-wrap gap-2 max-sm:[&>button]:grow">
          <BuyButtons item={item} today={today} actions={actions} />
        </div>
      )}
    </li>
  );
}

type ListProps = {
  items: ShoppingItem[];
  today: string;
  actions: ShoppingActions;
  tab: ShoppingTab;
};

function Section({
  items,
  today,
  actions,
  title,
  soon = false,
}: Omit<ListProps, "tab"> & { title: string; soon?: boolean }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 font-semibold">
        {soon && (
          <ShopIcon
            name="clock"
            className="size-5 text-amber-700 dark:text-amber-300"
          />
        )}
        {title}
        <span className={muted}>{items.length + t.count}</span>
      </h3>
      <ul
        className={panel + " divide-y divide-slate-100 dark:divide-slate-700"}
      >
        {items.map((item) => (
          <ItemRow item={item} key={item.id} today={today} actions={actions} />
        ))}
      </ul>
    </section>
  );
}

function EmptyList({
  tab,
  planned = false,
}: {
  tab: ShoppingTab;
  planned?: boolean;
}) {
  return (
    <div
      className={
        panel + " flex flex-col items-center px-5 py-10 text-center sm:py-14"
      }
    >
      <span className="mb-4 rounded-2xl bg-teal-50 p-4 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
        <ShopIcon name={icons[tab]} className="size-9" />
      </span>
      <h3 className="mb-2 font-bold">{empty[tab]}</h3>
      <p className={muted + " max-w-sm leading-6"}>
        {planned ? empty.planned : empty[(tab + "Help") as keyof typeof empty]}
      </p>
    </div>
  );
}

export function ShoppingList({ items, today, actions, tab }: ListProps) {
  if (tab === "history")
    return items.some((i) => i.purchases.length > 0) ? (
      <PurchaseHistory items={items} onShow={actions.show} />
    ) : (
      <EmptyList tab={tab} />
    );
  const props = { today, actions };
  if (tab === "wish") {
    const wishes = items.filter((item) => item.kind === "wish" && !item.done);
    return wishes.length ? (
      <Section {...props} title={t.wish} items={wishes} />
    ) : (
      <EmptyList tab={tab} />
    );
  }
  const repeated = items
    .filter((item) => item.schedule)
    .sort((a, b) =>
      (a.schedule?.due ?? "").localeCompare(b.schedule?.due ?? ""),
    );
  if (tab === "repeat")
    return repeated.length ? (
      <Section {...props} title={t.recurring} items={repeated} />
    ) : (
      <EmptyList tab={tab} />
    );
  const soon = repeated.filter(
    (item) => item.schedule && isSuggested(item.schedule, today),
  );
  const once = items.filter((item) => item.kind === "once" && !item.done);
  if (!soon.length && !once.length)
    return <EmptyList tab={tab} planned={repeated.length > 0} />;
  return (
    <div className="space-y-6">
      <Section {...props} title={t.soon} soon items={soon} />
      <Section {...props} title={t.once} items={once} />
    </div>
  );
}
