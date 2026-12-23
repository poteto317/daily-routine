"use client";

import { useRef, useState } from "react";
import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";
import { useTodoListDetailAddAction } from "./useTodoListDetailAddAction";
import texts from "./locales/ja.json";

export type TodoListAddFormProps = {
  onAddAction: (title: string) => void;
};

/**
 * Todo アイテムの新規追加フォーム（リスト下部）。
 * テキスト入力・Enter キー・追加ボタンを担当する。
 * 1 文字ごとに一覧の全項目を描画し直さないよう、入力中の文字は自分で持つ。
 */
export const TodoListAddForm = ({ onAddAction }: TodoListAddFormProps) => {
  const [inputText, setInputText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { handleAdd } = useTodoListDetailAddAction({
    inputText,
    onAdd: onAddAction,
    setInputText,
    inputRef,
  });

  return (
    <div className="flex gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-gray-600">
      <input
        ref={inputRef}
        type="text"
        value={inputText}
        onChange={(e) => setInputText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isImeComposingKeyDown(e)) {
            handleAdd();
          }
        }}
        placeholder={texts.list.itemPlaceholder}
        className="flex-1 text-sm px-3 py-2 border border-gray-300 dark:border-gray-500 rounded-lg dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-400"
      />
      <button
        type="button"
        onClick={handleAdd}
        disabled={!inputText.trim()}
        className="text-sm bg-teal-500 hover:bg-teal-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg font-medium transition-colors shrink-0"
      >
        {texts.list.addButton}
      </button>
    </div>
  );
};
