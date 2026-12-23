import { useCallback, useRef } from "react";

/**
 * 編集を確定するときに使う、入力中の文字を持つ。
 * 書き換えても描画が起きないので、1 文字ごとに一覧の全項目を描画し直さない。
 * 編集中の項目が折りたたみで画面から外れても、文字が残る。
 */
export const useEditingTitleRef = () => {
  const titleRef = useRef("");
  const readTitle = useCallback(() => titleRef.current, []);
  const writeTitle = useCallback((title: string) => {
    titleRef.current = title;
  }, []);

  return { readTitle, writeTitle };
};
