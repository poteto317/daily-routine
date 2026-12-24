import { createItem, createNamedList as createList } from "./todoFixtures";
import {
  cutTodoItemsAndPersist,
  pasteTodoItemsAndPersist,
} from "../todoListCutPastePersistActions";

import {
  cutTodoItemsFromLists,
  pasteTodoItemsToLists,
} from "../todoListCutPasteActions";

export const checkCutAndPersist = () => {
  const lists = [createList()];
  const persist = jest.fn();
  const cutItems = [createItem({ id: "a" })];
  const updatedLists = [createList({ items: [] })];
  (cutTodoItemsFromLists as jest.Mock).mockReturnValue({
    updatedLists,
    cutItems,
  });

  const result = cutTodoItemsAndPersist({
    lists,
    listId: "list-1",
    itemIds: new Set(["a"]),
    persist,
  });

  expect(persist).toHaveBeenCalledWith(updatedLists);
  expect(result).toBe(cutItems);
};
export const checkEmptyCut = () => {
  const lists = [createList()];
  const persist = jest.fn();
  (cutTodoItemsFromLists as jest.Mock).mockReturnValue({
    updatedLists: lists,
    cutItems: [],
  });

  const result = cutTodoItemsAndPersist({
    lists,
    listId: "list-1",
    itemIds: new Set(["missing"]),
    persist,
  });

  expect(result).toEqual([]);
  expect(persist).not.toHaveBeenCalled();
};
export const checkMissingPasteTarget = () => {
  const lists = [createList({ id: "list-1" })];
  const persist = jest.fn();
  const items = [createItem({ id: "a" })];

  pasteTodoItemsAndPersist({
    lists,
    listId: "missing-list",
    items,
    persist,
  });

  expect(pasteTodoItemsToLists).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
};
