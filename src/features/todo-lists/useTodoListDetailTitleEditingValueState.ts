import { useRef, useState } from "react";
import { useEditingTitleRef } from "./useEditingTitleRef";

export const useTodoListDetailTitleEditingValueState = () => {
  const [editingListTitle, setEditingListTitle] = useState(false);
  const { readTitle: readEditingListTitle, writeTitle: writeEditingListTitle } =
    useEditingTitleRef();
  const listTitleInputRef = useRef<HTMLInputElement>(null);

  return {
    editingListTitle,
    listTitleInputRef,
    readEditingListTitle,
    setEditingListTitle,
    writeEditingListTitle,
  };
};
