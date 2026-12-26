import { useEffect, useState } from "react";
import { usePhotoAuth } from "@/hooks/usePhotoAuth";
import { getAuthInstance, isAppCheckReady } from "@/lib/firebase";
import { getCurrentUserId } from "@/lib/storage/core";
import texts from "../locales/ja.json";
import { ReceiptPhotoPicker } from "./ReceiptPhotoPicker";
import { ReceiptConfirmation } from "./ReceiptConfirmation";
import { useReceiptScan } from "./useReceiptScan";

const t = texts.receipt;
type Props = { onSaved: (date: string) => void };

const ReceiptSession = ({
  isCurrent,
  onSaved,
}: {
  onSaved: (date: string, merged: boolean) => void;
  isCurrent: () => boolean;
}) => {
  const { state, scan, cancel, resetAccount } = useReceiptScan(isCurrent);
  if (state.type === "review")
    return (
      <ReceiptConfirmation
        draft={state.draft}
        categories={state.categories}
        image={state.image}
        isCurrent={isCurrent}
        onAccountChange={resetAccount}
        onCancel={cancel}
        onSaved={(date, merged) => {
          cancel();
          onSaved(date, merged);
        }}
      />
    );
  if (state.type === "busy")
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3">
        <p
          role="status"
          className="flex items-center gap-2 font-medium text-emerald-900"
        >
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full border-2 border-emerald-700 border-t-transparent motion-safe:animate-spin"
          />
          {t.busy}
        </p>
        <button
          type="button"
          onClick={cancel}
          className="rounded-lg border border-emerald-700 bg-white px-4 py-2 text-emerald-900"
        >
          {t.stop}
        </button>
      </div>
    );

  return (
    <section aria-label={t.title} className="space-y-2">
      <ReceiptPhotoPicker onPhoto={scan} />
      {state.error && (
        <p role="alert" className="text-red-800">
          {t[state.error]}
        </p>
      )}
    </section>
  );
};

export const BudgetReceipt = ({
  month,
  onSaved,
}: Props & { month: string }) => {
  const [registered, setRegistered] = useState<{
    month: string;
    merged: boolean;
  } | null>(null);
  useEffect(() => {
    if (!registered) return;
    const timer = setTimeout(() => setRegistered(null), 5000);
    return () => clearTimeout(timer);
  }, [registered]);
  const { uid, status, generation, generationRef } = usePhotoAuth();
  if (status === "unavailable" || status === "loading") return null;
  const isCurrent = () =>
    generation === generationRef.current &&
    getAuthInstance().currentUser?.uid === uid &&
    getCurrentUserId() === uid;

  return (
    <div className="mb-4 text-sm text-slate-700 dark:text-slate-900">
      {registered?.month === month && (
        <p className="mb-2 font-bold text-emerald-800" role="status">
          {registered.merged ? t.merged : t.success}
        </p>
      )}
      {status !== "signed-in" || !uid ? (
        <p>{t.signIn}</p>
      ) : !isAppCheckReady() ? (
        <p>{t.unavailable}</p>
      ) : (
        <ReceiptSession
          key={month + "-" + generation}
          isCurrent={isCurrent}
          onSaved={(date, merged) => {
            setRegistered({ month: date.slice(0, 7), merged });
            onSaved(date);
          }}
        />
      )}
    </div>
  );
};
