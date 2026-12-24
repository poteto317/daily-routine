import { useState } from "react";

/** 初期表示と明示的な再読込だけでストレージを読む。再読込では書き戻さない。 */
export const usePersistedList = <T>(
  load: () => T[],
  save: (items: T[]) => void,
) => {
  const [items, setItems] = useState(load);

  const persist = (next: T[]) => {
    setItems(next);
    save(next);
  };

  const reloadItems = () => setItems(load());
  return { items, persist, reloadItems };
};
