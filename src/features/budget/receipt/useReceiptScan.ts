import { useLayoutEffect, useRef, useState } from "react";
import { preparePhoto } from "@/lib/photo/preparePhoto";
import { UnreadablePhotoError } from "@/lib/photo/unreadablePhotoError";
import type { BudgetCategory } from "@/types/routine";
import {
  hasSameCategory,
  readCheckoutCategories,
} from "../checkout/categories";
import { scanReceipt } from "./scanReceipt";
import type { ReceiptDraft } from "./receiptDraft";

type ScanError =
  "account" | "notReceipt" | "unavailable" | "limit" | "unreadable" | "failed";
type ScanState =
  | { type: "idle"; error?: ScanError }
  | { type: "busy" }
  | {
      type: "review";
      image: string;
      draft: ReceiptDraft;
      categories: BudgetCategory[];
    };

const scanError = (error: unknown): ScanError => {
  if (error instanceof UnreadablePhotoError) return "unreadable";
  switch ((error as { code?: unknown } | null)?.code) {
    case "functions/resource-exhausted":
      return "limit";
    case "functions/unauthenticated":
    case "functions/permission-denied":
    case "functions/failed-precondition":
      return "unavailable";
    default:
      return "failed";
  }
};

/** 認証世代と表示月ごとにマウントし直し、古い要求の応答は反映しない。 */
export const useReceiptScan = (isCurrent: () => boolean) => {
  const [state, setState] = useState<ScanState>({ type: "idle" });
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => active.current?.abort(), []);

  const cancel = () => {
    active.current?.abort();
    active.current = null;
    setState({ type: "idle" });
  };
  const resetAccount = () => setState({ type: "idle", error: "account" });
  const scan = async (photo: File | { jpeg: string }) => {
    if (active.current) return;
    if (!isCurrent()) return resetAccount();
    const request = new AbortController();
    const { signal } = request;
    active.current = request;
    setState({ type: "busy" });
    try {
      const image =
        "jpeg" in photo ? photo.jpeg : await preparePhoto(photo, signal);
      signal.throwIfAborted();
      if (!isCurrent()) return resetAccount();
      const sent = readCheckoutCategories();
      const draft = await scanReceipt(image, sent, signal);
      signal.throwIfAborted();
      if (!isCurrent()) return resetAccount();
      if (!draft) return setState({ type: "idle", error: "notReceipt" });
      const categories = readCheckoutCategories();
      const categoryId = hasSameCategory(draft.categoryId, sent, categories)
        ? draft.categoryId
        : "";
      setState({
        type: "review",
        draft: { ...draft, categoryId },
        image,
        categories,
      });
    } catch (error) {
      if (!signal.aborted) setState({ type: "idle", error: scanError(error) });
    } finally {
      request.abort();
      if (active.current === request) active.current = null;
    }
  };
  return { state, scan, cancel, resetAccount };
};
