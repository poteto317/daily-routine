import { useRef, useState } from "react";

export const useNameFormState = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [showForm, setShowForm] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const openForm = () => setShowForm(true);
  const closeForm = () => {
    setShowForm(false);
    setNameInput("");
  };
  return { inputRef, showForm, nameInput, setNameInput, openForm, closeForm };
};
