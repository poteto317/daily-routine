import type { Offer, ShoppingItem } from "./types";
import type { ShoppingActions } from "./view";
import { Button, muted, panel } from "./controls";
import { ShopIcon } from "./ShopIcon";
import { BuyButtons } from "./ShoppingList";
import { scheduleLabel, yen } from "./format";
import { ItemHistory } from "./PurchaseHistory";
import { productLink } from "./validation";
import texts from "./locales/ja.json";

const t = texts.detail;
type DetailProps = {
  item: ShoppingItem;
  actions: ShoppingActions;
  today: string;
};
type OfferProps = Pick<DetailProps, "item" | "actions"> & { offer: Offer };

function Candidate({ offer, item, actions }: OfferProps) {
  const url = productLink(offer.url);
  return (
    <article
      aria-label={offer.product}
      className={panel + " flex min-w-0 flex-col gap-3 p-4 wrap-anywhere"}
    >
      <div>
        <h4 className="font-bold">{offer.product}</h4>
        {offer.store && <p className={muted}>{offer.store}</p>}
      </div>
      <div>
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {texts.offer.price}
        </div>
        <div className="text-lg font-bold text-teal-800 tabular-nums dark:text-teal-200">
          {yen(offer.amount)}
        </div>
      </div>
      {offer.note && (
        <p className={muted + " whitespace-pre-wrap"}>{offer.note}</p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-1">
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal-800 hover:underline dark:text-teal-200"
          >
            {t.openLink}
            <ShopIcon name="external" className="size-4" />
            <span className="sr-only">{texts.common.newTab}</span>
          </a>
        )}
        <div className="ml-auto flex">
          <Button
            tone="plain"
            onClick={() => actions.open({ type: "offer", item, offer })}
          >
            {texts.common.edit}
          </Button>
          <Button
            tone="plain"
            onClick={() => actions.open({ type: "removeOffer", item, offer })}
          >
            {texts.common.remove}
          </Button>
        </div>
      </div>
      {!item.done && (
        <Button
          tone="soft"
          onClick={() => actions.open({ type: "purchase", item, offer })}
        >
          {t.buyOffer}
        </Button>
      )}
    </article>
  );
}

export function ShoppingDetail({ item, today, actions }: DetailProps) {
  const { schedule, kind, note, offers } = item;
  return (
    <div className="space-y-7">
      <section className={panel + " space-y-3 p-4 sm:p-5"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-100">
            {item.done ? t.paid : texts.kind[kind]}
          </span>
          <Button
            tone="plain"
            onClick={() => actions.open({ type: "edit", item })}
          >
            <ShopIcon name="edit" className="size-4" />
            {texts.page.editTitle}
          </Button>
        </div>
        {schedule && (
          <div>
            <p className="font-semibold">{scheduleLabel(schedule)}</p>
            <p className={muted}>
              {schedule.automatic ? t.automatic : t.fixed}
              {schedule.deferred && " ・ " + texts.list.deferred}
            </p>
          </div>
        )}
        {note && <p className="wrap-anywhere whitespace-pre-wrap">{note}</p>}
        <div className="flex flex-wrap gap-2 max-sm:[&>button]:grow">
          <BuyButtons item={item} today={today} actions={actions} />
        </div>
      </section>
      {(kind === "wish" || offers.length > 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">{t.offers}</h3>
            <Button onClick={() => actions.open({ type: "offer", item })}>
              <ShopIcon name="plus" className="size-4" />
              {t.addOffer}
            </Button>
          </div>
          {!offers.length ? (
            <p className={muted}>{t.emptyOffers}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {offers.map((offer) => (
                <Candidate
                  key={offer.id}
                  offer={offer}
                  item={item}
                  actions={actions}
                />
              ))}
            </div>
          )}
        </section>
      )}
      <ItemHistory item={item} open={actions.open} />
      <div className="border-t border-slate-200 pt-3 text-right dark:border-slate-700">
        <Button
          tone="plain"
          className="text-rose-700! dark:text-rose-300!"
          onClick={() => actions.open({ type: "remove", item })}
        >
          {t.remove}
        </Button>
      </div>
    </div>
  );
}
