import { getFunctions, httpsCallable } from "firebase/functions";
import { getAuthInstance } from "@/lib/firebase";
import type { BudgetCategory } from "@/types/routine";
import { toReceiptDraft, type ReceiptDraft } from "./receiptDraft";

type ScanInput = { image: string; categories: string[] };

/** ID は端末内に残し、送信した並びでのみカテゴリ番号を解釈する。 */
export const scanReceipt = async (
  image: string,
  categories: BudgetCategory[],
  signal: AbortSignal,
): Promise<ReceiptDraft | null> => {
  const sent = categories
    .filter((category) => category.name.trim())
    .slice(0, 100);
  const functions = getFunctions(getAuthInstance().app, "asia-northeast1");
  const scan = httpsCallable<ScanInput, unknown>(
    functions,
    "scanBudgetReceipt",
    { timeout: 70_000, signal },
  );
  const { data } = await scan({
    image,
    categories: sent.map(({ name }) => name.trim().slice(0, 100)),
  });
  return toReceiptDraft(data, sent);
};
