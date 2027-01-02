"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  clearUndoOffer,
  getUndoOffer,
  subscribeUndoOffer,
  type UndoOffer,
} from "@/lib/undo";
import texts from "./locales/ja.json";

/** 表示しておく時間。ポインターかフォーカスがある間は数えない */
const VISIBLE_MS = 10_000;

const t = texts.undoToast;
const buttonClassName =
  "min-h-11 px-3 text-sm font-medium shrink-0 rounded-lg hover:bg-slate-700";

const UndoToastContent = ({ offer }: { offer: UndoOffer }) => {
  const [notice, setNotice] = useState<"failed" | "superseded" | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isPaused = isHovered || isFocused;

  useEffect(() => {
    if (isPaused) return;
    const timer = setTimeout(() => clearUndoOffer(offer), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [offer, isPaused, notice]);

  const handleUndo = () => {
    const result = offer.undo();
    if (result === "failed") {
      setNotice(result);
      return;
    }
    if (result === "superseded") {
      // 押したボタンが消えるので、フォーカスが外れたとみなして時間を数える
      setIsFocused(false);
      setNotice(result);
      return;
    }
    clearUndoOffer(offer);
  };

  return (
    <div
      className="pointer-events-auto flex items-center gap-1 w-full max-w-md rounded-xl bg-slate-800 pl-4 pr-1 py-1 text-white shadow-lg"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
    >
      <p className="flex-1 min-w-0 py-2 text-sm wrap-anywhere line-clamp-3">
        {notice ? t[notice] : offer.message}
      </p>
      {notice !== "superseded" && (
        <button
          type="button"
          onClick={handleUndo}
          className={`${buttonClassName} text-blue-300`}
        >
          {t.undoLabel}
        </button>
      )}
      <button
        type="button"
        onClick={() => clearUndoOffer(offer)}
        className={buttonClassName}
      >
        {t.dismissLabel}
      </button>
    </div>
  );
};

/**
 * 削除した直後に「元に戻す」を出す。どの画面の削除でも使うため、アプリ全体で 1 つだけ置く。
 *
 * 読み上げられるように、中身が無いときも入れ物（role="status"）を置いておく。
 * 画面の下端に固定する保存失敗・更新のバナーと重ならない高さに出す。
 */
export const UndoToast = () => {
  const offer = useSyncExternalStore(
    subscribeUndoOffer,
    getUndoOffer,
    () => null,
  );

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4"
    >
      {offer && <UndoToastContent key={offer.id} offer={offer} />}
    </div>
  );
};
