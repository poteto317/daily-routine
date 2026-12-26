import { createTaskList } from "./todoFixtures";
import { updateTodoListHideCompletedAndPersist } from "../todoListPageStateActions";

const baseList = createTaskList();

describe("todoListPageStateActions", () => {
  it("hideCompleted 更新後に永続化する", () => {
    const persist = jest.fn();

    const nextLists = updateTodoListHideCompletedAndPersist({
      lists: [baseList],
      listId: "list-1",
      hideCompleted: true,
      persist,
    });

    expect(nextLists[0].hideCompleted).toBe(true);
    expect(persist).toHaveBeenCalledWith(nextLists);
  });
});
