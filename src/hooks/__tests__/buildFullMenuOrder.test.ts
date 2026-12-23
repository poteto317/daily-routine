import { buildFullMenuOrder } from "../headerMenuOrder";

describe("buildFullMenuOrder", () => {
  it("menuOrder の順を先頭にし、未知の ID を残す", () => {
    const order = buildFullMenuOrder(["budget", "future-item"], []);

    expect(order.slice(0, 2)).toEqual(["budget", "future-item"]);
    expect(order).toContain("journal");
  });

  it("menuOrder にだけある旧来の todo-lists は外し、リストの ID を含める", () => {
    const order = buildFullMenuOrder(["todo-lists"], ["todo-list-a"]);

    expect(order).not.toContain("todo-lists");
    expect(order).toContain("todo-list-a");
  });
});
