import { ItemForm } from "./ItemForm";
import { OfferForm } from "./OfferForm";
import { PurchaseForm, CorrectionForm } from "./PurchaseForm";
import { ShoppingForm } from "./formFields";
import { dateLabel, scheduleLabel, yen } from "./format";
import { PageHeading } from "./PageHeading";
import type { Commit, Operation } from "./view";
import { tabFor } from "./view";
import type { ShoppingItem } from "./types";
import { createItem, editItem, saveOffer, removeOffer } from "./items";
import {
  correctPurchase,
  recordPurchase,
  restoresSchedule,
  undoLatest,
} from "./purchases";
import texts from "./locales/ja.json";

const { page, detail, operation: t } = texts;

type Props = {
  action: Operation;
  today: string;
  commit: Commit;
  onCancel: () => void;
  saveError?: string;
};

function titleFor(action: Operation) {
  switch (action.type) {
    case "new":
      return page.newTitle;
    case "edit":
      return page.editTitle;
    case "remove":
      return detail.remove;
    case "removeOffer":
      return t.removeOffer;
    case "offer":
      return action.offer ? t.editOffer : t.newOffer;
    case "purchase":
      return t.purchase;
    case "correct":
      return detail.correct;
    case "undo":
      return detail.undo;
  }
}

export function ShoppingOperation(props: Props) {
  const { action } = props;
  return (
    <>
      <PageHeading title={titleFor(action)} />
      {"item" in action && (
        <p className="mb-3 font-semibold wrap-anywhere text-teal-800 dark:text-teal-200">
          {action.item.name}
        </p>
      )}
      <OperationForm {...props} />
    </>
  );
}

function OperationForm({ action, today, commit, onCancel, saveError }: Props) {
  const common = { onCancel, saveError };
  if (action.type === "new")
    return (
      <ItemForm
        {...common}
        today={today}
        initialKind={action.kind}
        onSave={(draft) => {
          const item = createItem(draft);
          commit({ add: [item] }, item.name + page.added, {
            tab: tabFor(item.kind),
            detail: item.kind === "wish" ? item.id : null,
          });
        }}
      />
    );

  const { item } = action;
  const save = (next: ShoppingItem, message = page.saved) =>
    commit({ original: item, next }, message);
  const confirm = { onCancel, error: saveError, submit: t.delete };
  switch (action.type) {
    case "edit":
      return (
        <ItemForm
          {...common}
          today={today}
          item={item}
          onSave={(draft) =>
            commit(
              { original: item, next: editItem(item, draft) },
              page.saved,
              item.kind === draft.kind ? {} : { tab: tabFor(draft.kind) },
            )
          }
        />
      );
    case "purchase":
      return (
        <PurchaseForm
          {...common}
          today={today}
          item={item}
          offer={action.offer}
          onSave={(entry) => {
            const updated = recordPurchase(item, entry);
            save(
              updated,
              page.recorded +
                (updated.schedule
                  ? " " + scheduleLabel(updated.schedule, item.schedule)
                  : ""),
            );
          }}
        />
      );
    case "correct":
      return (
        <CorrectionForm
          {...common}
          purchase={action.purchase}
          onSave={(change) =>
            save(correctPurchase(item, action.purchase.id, change))
          }
        />
      );
    case "offer":
      return (
        <OfferForm
          {...common}
          offer={action.offer}
          onSave={(draft) => save(saveOffer(item, draft, action.offer?.id))}
        />
      );
    case "removeOffer":
      return (
        <ShoppingForm
          {...confirm}
          onSubmit={() =>
            save(removeOffer(item, action.offer.id), page.removed)
          }
        >
          <p className="font-bold wrap-anywhere">{action.offer.product}</p>
          <p>{t.removeProduct}</p>
        </ShoppingForm>
      );
    case "remove":
      return (
        <ShoppingForm
          {...confirm}
          onSubmit={() =>
            commit({ original: item, next: null }, page.removed, {
              detail: null,
            })
          }
        >
          <p>{t.removeAll}</p>
        </ShoppingForm>
      );
    case "undo": {
      const last = item.purchases[0];
      const result = restoresSchedule(item)
        ? t.restore
        : item.schedule
          ? t.keep
          : item.done
            ? t.active
            : t.undoOnly;
      return (
        <ShoppingForm
          {...confirm}
          submit={t.undo}
          onSubmit={() => save(undoLatest(item), page.undoResult)}
        >
          <p className="font-semibold wrap-anywhere">
            {dateLabel(last.date)} ・ {yen(last.amount)} {last.product}
          </p>
          <p>{result}</p>
        </ShoppingForm>
      );
    }
  }
}
