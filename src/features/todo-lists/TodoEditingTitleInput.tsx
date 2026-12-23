"use client";

import { useState, type InputHTMLAttributes, type RefObject } from "react";
import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";

type TodoEditingTitleInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "autoFocus" | "className" | "aria-label"
> & {
  "data-item-id"?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** 入力中の文字を読む。出るときに 1 回だけ呼ぶ */
  readTitleAction: () => string;
  onChangeTitleAction: (title: string) => void;
  onCommitAction: () => void;
  onCancelAction: () => void;
};

/**
 * 項目とリスト名の編集中だけ出す入力欄。
 * 画面に出す文字を自分で持ち、入力のたびに確定用の文字へも書く。
 */
export const TodoEditingTitleInput = ({
  inputRef,
  readTitleAction,
  onChangeTitleAction,
  onCommitAction,
  onCancelAction,
  ...inputProps
}: TodoEditingTitleInputProps) => {
  const [title, setTitle] = useState(readTitleAction);

  return (
    <input
      {...inputProps}
      ref={inputRef}
      type="text"
      value={title}
      onChange={(e) => {
        setTitle(e.target.value);
        onChangeTitleAction(e.target.value);
      }}
      onBlur={onCommitAction}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !isImeComposingKeyDown(e)) onCommitAction();
        if (e.key === "Escape") onCancelAction();
      }}
    />
  );
};
