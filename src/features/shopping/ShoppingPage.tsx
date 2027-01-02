"use client";

import { useState } from "react";
import { clearUndoOffer, deleteWithUndo } from "@/lib/undo";
import { ShoppingOperation } from "./ShoppingOperation";
import { ShoppingList, ShoppingTabs } from "./ShoppingList";
import { ShoppingDetail } from "./ShoppingDetail";
import { PageHeading } from "./PageHeading";
import { Button, Alert } from "./controls";
import { ShopIcon } from "./ShopIcon";
import { useShopping } from "./useShopping";
import {
  commitShopping,
  notifyShopping,
  ShoppingError,
  type ShoppingChange,
} from "./storage";
import { STORAGE_KEY_SHOPPING } from "./storageKeys";
import { defer, isSuggested } from "./schedule";
import { scheduleLabel } from "./format";
import { removeOffer, reopen } from "./items";
import {
  tabFor,
  type Operation,
  type ShoppingActions,
  type Commit,
  type ShoppingTab,
  type Destination,
} from "./view";
import type { ShoppingItem } from "./types";
import texts from "./locales/ja.json";

const { page } = texts;
type Props = { items: ShoppingItem[]; today: string; uid: string };

function ShoppingWorkspace({ items, today, uid }: Props) {
  const [tab, setTab] = useState<ShoppingTab>("now");
  const [detailId, setDetail] = useState<string | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const detail = items.find((item) => item.id === detailId);

  function finish(message = "", destination: Destination = {}) {
    setNotice(message);
    setError("");
    setOperation(null);
    if (destination.tab) setTab(destination.tab);
    if (destination.detail !== undefined) setDetail(destination.detail);
  }

  const commit: Commit = (change, message, destination) => {
    try {
      commitShopping(uid, change);
    } catch (e) {
      setNotice("");
      setError(e instanceof ShoppingError ? e.message : texts.error.write);
      return;
    }
    finish(message, destination);
  };
  /** 削除は確認せずに行い、元に戻せるように知らせる */
  const remove = (
    name: string,
    change: ShoppingChange,
    destination?: Destination,
  ) =>
    deleteWithUndo({
      key: STORAGE_KEY_SHOPPING,
      message: page.deletedTemplate.replace("{name}", () => name),
      remove: () => commit(change, "", destination),
      onRestored: notifyShopping,
    });
  const actions: ShoppingActions = {
    open(action) {
      // 開いた時点の品目と保存データが違うと保存を断るので、入力中に元へ戻させない
      clearUndoOffer();
      setNotice("");
      setError("");
      setOperation(action);
    },
    show(id) {
      finish("", { detail: id });
    },
    postpone(item) {
      if (!item.schedule || !isSuggested(item.schedule, today)) return;
      const schedule = defer(item.schedule, today);
      commit(
        { original: item, next: { ...item, schedule } },
        item.name +
          page.deferred +
          " " +
          scheduleLabel(schedule, item.schedule),
      );
    },
    reopen(item) {
      commit({ original: item, next: reopen(item) }, page.reopened, {
        tab: tabFor(item.kind),
      });
    },
    remove(item) {
      remove(item.name, { original: item, next: null }, { detail: null });
    },
    removeOffer(item, offer) {
      remove(offer.product, {
        original: item,
        next: removeOffer(item, offer.id),
      });
    },
  };

  if (operation)
    return (
      <ShoppingOperation
        action={operation}
        today={today}
        onCancel={() => finish()}
        commit={commit}
        saveError={error}
      />
    );

  const feedback = (
    <>
      <div
        role="status"
        className="mb-4 rounded-xl bg-teal-100 px-4 py-3 text-sm font-medium wrap-anywhere text-teal-950 empty:hidden dark:bg-teal-950 dark:text-teal-100"
      >
        {notice}
      </div>
      {error && <Alert message={error} />}
    </>
  );
  if (detailId !== null)
    return (
      <>
        <PageHeading
          key={detailId}
          title={detail?.name ?? page.title}
          onBack={() => finish("", { detail: null })}
        />
        {feedback}
        {detail ? (
          <ShoppingDetail item={detail} today={today} actions={actions} />
        ) : (
          <Alert message={page.missing} />
        )}
      </>
    );

  const kind = tab === "repeat" || tab === "wish" ? tab : "once";
  return (
    <>
      <PageHeading title={page.title} showBasket>
        <Button
          tone="primary"
          className="shrink-0"
          onClick={() => actions.open({ type: "new", kind })}
        >
          <ShopIcon name="plus" className="size-4" />
          {page.add}
        </Button>
      </PageHeading>
      <ShoppingTabs tab={tab} onSelect={(next) => finish("", { tab: next })} />
      {feedback}
      <ShoppingList items={items} today={today} actions={actions} tab={tab} />
    </>
  );
}

export function ShoppingPage() {
  const { items, today, uid } = useShopping();
  return (
    <div className="min-h-screen bg-linear-to-b from-teal-50 via-slate-50 to-slate-50 text-slate-900 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 dark:text-slate-100">
      <main className="mx-auto max-w-3xl px-3 py-5 sm:px-6 sm:py-8">
        {!items ? (
          <Alert message={texts.error.read} />
        ) : !uid ? (
          <Alert message={page.login} />
        ) : (
          <ShoppingWorkspace key={uid} uid={uid} items={items} today={today} />
        )}
      </main>
    </div>
  );
}
