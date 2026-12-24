"use client";

import { TodoCreateForm } from "./TodoCreateForm";
import { normalizeTitle } from "./todoListTitleNormalization";
import texts from "./locales/ja.json";

type Props = {
  inputRef: React.RefObject<HTMLInputElement | null>;
  titleInput: string;
  onChangeTitleAction: (value: string) => void;
  onCreateAction: () => void;
  onCancelAction: () => void;
};

/** 新規 Todo リスト作成フォーム（入力 + 作成/キャンセルボタン）。 */
export const TodoListCreateForm = ({
  inputRef,
  titleInput,
  onChangeTitleAction,
  onCreateAction,
  onCancelAction,
}: Props) => {
  // 空判定はハンドラ側と同じ正規化ヘルパーに委ね、判定方法が分岐しないようにする
  const canSubmit = normalizeTitle(titleInput) !== null;
  return (
    <TodoCreateForm
      inputRef={inputRef}
      value={titleInput}
      onChange={onChangeTitleAction}
      onCreateAction={onCreateAction}
      onCancelAction={onCancelAction}
      canSubmit={canSubmit}
      labels={texts.management}
      placeholder={texts.management.titlePlaceholder}
    />
  );
};
