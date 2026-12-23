"use client";

import { useEffect, useRef, type SyntheticEvent } from "react";
import texts from "./locales/ja.json";

/**
 * Android の「戻る」が続くと、ブラウザは cancel を止めてもモーダルを閉じるので、開き直す。
 * close は遅れて届くため、部品を外した後や、既に開き直した後のものは無視する。
 */
const reopen = ({ currentTarget }: SyntheticEvent<HTMLDialogElement>) => {
  if (currentTarget.isConnected && !currentTarget.open) {
    currentTarget.showModal();
  }
};

/**
 * 更新が終わるまで、キーボードを含めて画面を操作できなくする。
 *
 * 待つ間に入力した内容は、再読み込みで消えるため。
 */
export const AppUpdateProgressDialog = () => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    // React の onKeyDown では、document に直接登録された useCloseOnEscape などを
    // 止められず、背後のフォームが閉じて入力が消える。window の capture で先に受ける
    const blockKey = (event: KeyboardEvent) => {
      event.stopImmediatePropagation();
      if (event.key === "Escape") event.preventDefault();
    };
    window.addEventListener("keydown", blockKey, true);
    return () => window.removeEventListener("keydown", blockKey, true);
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={texts.updating}
      onCancel={(event) => event.preventDefault()}
      onClose={reopen}
      className="m-auto rounded-xl bg-white dark:bg-gray-800 px-6 py-4 text-gray-900 dark:text-gray-100 shadow-lg backdrop:bg-black/50"
    >
      <p>{texts.updating}</p>
    </dialog>
  );
};
