import {
  useCallback,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { addTodoItemFromDetailInput } from "./todoListPageViewActions";

type UseTodoListDetailAddActionParams = {
  inputText: string;
  onAdd: (title: string) => void;
  setInputText: Dispatch<SetStateAction<string>>;
  inputRef: RefObject<HTMLInputElement | null>;
};

export const useTodoListDetailAddAction = ({
  inputText,
  onAdd,
  setInputText,
  inputRef,
}: UseTodoListDetailAddActionParams) => {
  const handleAdd = useCallback(() => {
    return addTodoItemFromDetailInput({
      inputText,
      onAdd,
      clearInput: () => setInputText(""),
      // 追加後は入力欄からフォーカスを外し、モバイルのソフトウェアキーボードを閉じる
      blurInput: () => inputRef.current?.blur(),
    });
  }, [inputRef, inputText, onAdd, setInputText]);

  return {
    handleAdd,
  };
};
