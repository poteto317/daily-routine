/** @jest-environment node */
import { ApiError } from "../../errors";
import { todoCategoryOperations } from "../../operations/todo/todoCategoryOperations";
import type { OperationContext } from "../../operations/types";

const NOW = new Date("2026-10-05T00:00:00.000Z");

const context = (
  overrides: Partial<OperationContext> = {},
): OperationContext => ({
  data: {},
  query: {},
  body: {},
  now: NOW,
  ...overrides,
});

describe("todoCategoryOperations", () => {
  const existing = [
    {
      id: "todo-category-1",
      name: "買い物",
      color: "bg-red-50" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ];

  it("list は既存配列を返し、未設定なら空配列", () => {
    expect(
      todoCategoryOperations.list(
        context({ data: { todoCategories: existing } }),
      ),
    ).toEqual({ status: 200, body: { categories: existing } });
    expect(todoCategoryOperations.list(context())).toEqual({
      status: 200,
      body: { categories: [] },
    });
  });

  it("create は ID と createdAt を採番し、color を任意で受け付ける", () => {
    const outcome = todoCategoryOperations.create(
      context({
        data: { todoCategories: existing },
        body: { name: " 仕事 ", color: "bg-blue-50" },
      }),
    );
    expect(outcome.status).toBe(201);
    const item = (outcome.body as { category: Record<string, unknown> })
      .category;
    expect(item.name).toBe("仕事");
    expect(item.color).toBe("bg-blue-50");
    expect(item.id).toMatch(/^todo-category-\d+-[a-z0-9]+$/);
    expect(item.createdAt).toBe(NOW.toISOString());
    expect(outcome.changes).toEqual({ todoCategories: [...existing, item] });
  });

  it("create で color: null が指定された場合は color プロパティを設定しない", () => {
    const outcome = todoCategoryOperations.create(
      context({
        data: { todoCategories: existing },
        body: { name: "無色", color: null },
      }),
    );
    expect(outcome.status).toBe(201);
    const item = (outcome.body as { category: Record<string, unknown> })
      .category;
    expect("color" in item).toBe(false);
  });

  it("create は空名・不正な color を 400 にする", () => {
    expect(() =>
      todoCategoryOperations.create(context({ body: { name: "  " } })),
    ).toThrow(ApiError);
    expect(() =>
      todoCategoryOperations.create(
        context({ body: { name: "a", color: "invalid-color" } }),
      ),
    ).toThrow(ApiError);
  });

  it("update は指定フィールドだけ変更し、id と createdAt は保持する", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: existing },
        id: "todo-category-1",
        body: { name: "日用品" },
      }),
    );
    expect(outcome.status).toBe(200);
    expect(outcome.changes).toEqual({
      todoCategories: [{ ...existing[0], name: "日用品" }],
    });
  });

  it("update で color: null を指定すると color プロパティが削除される（色解除）", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: existing },
        id: "todo-category-1",
        body: { color: null },
      }),
    );
    expect(outcome.status).toBe(200);
    const updated = (outcome.body as { category: Record<string, unknown> })
      .category;
    expect("color" in updated).toBe(false);
    expect(outcome.changes).toEqual({
      todoCategories: [
        {
          id: "todo-category-1",
          name: "買い物",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("update は存在しない ID を 404、空パッチを 400 にする", () => {
    expect(() =>
      todoCategoryOperations.update(
        context({
          data: { todoCategories: existing },
          id: "x",
          body: { name: "a" },
        }),
      ),
    ).toThrow(expect.objectContaining({ status: 404 }));
    expect(() =>
      todoCategoryOperations.update(
        context({
          data: { todoCategories: existing },
          id: "todo-category-1",
          body: {},
        }),
      ),
    ).toThrow(expect.objectContaining({ status: 400, code: "empty_patch" }));
  });

  it("remove は該当要素を除去し、存在しなければ 404", () => {
    const outcome = todoCategoryOperations.remove(
      context({
        data: { todoCategories: existing },
        id: "todo-category-1",
      }),
    );
    expect(outcome).toEqual({
      status: 200,
      body: { deleted: "todo-category-1" },
      changes: { todoCategories: [] },
    });
    expect(() =>
      todoCategoryOperations.remove(
        context({ data: { todoCategories: existing }, id: "nope" }),
      ),
    ).toThrow(expect.objectContaining({ status: 404 }));
  });
});

// createSimpleCollection（operations/simpleCollection.ts）の update の map・remove の filter を守る代表のテスト
// （4 つのコレクションで同じ実装なので、ここ 1 か所に置く）
describe("todoCategoryOperations（複数要素の配列）", () => {
  // id・name・createdAt・color のどの昇順・降順とも配列の順が一致しないようにしている（並べ替えて返す誤りを結果に出すため）
  const a = {
    id: "todo-category-3",
    name: "買い物",
    color: "bg-red-50" as const,
    createdAt: "2026-01-02T00:00:00.000Z",
  };
  const b = {
    id: "todo-category-1",
    name: "仕事",
    color: "bg-yellow-50" as const,
    createdAt: "2026-01-03T00:00:00.000Z",
  };
  const c = {
    id: "todo-category-2",
    name: "趣味",
    color: "bg-orange-50" as const,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  /** テストごとに新しい配列を作る（入力の書き換えを、ほかのテストへ漏らさない） */
  const threeItems = () => [{ ...a }, { ...b }, { ...c }];

  it("update は対象だけを変え、ほかの要素の値と順序はそのまま", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: threeItems() },
        id: b.id,
        body: { name: "家事" },
      }),
    );

    const updated = { ...b, name: "家事" };
    expect(outcome).toEqual({
      status: 200,
      body: { category: updated },
      changes: { todoCategories: [a, updated, c] },
    });
  });

  it("update で color: null にすると、対象の色だけが消え、ほかの要素の色は残る", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: threeItems() },
        id: b.id,
        body: { color: null },
      }),
    );

    // 未使用の変数を作らないよう、color 以外のキーを明示して組み立てる（lint の no-unused-vars）
    const withoutColor = { id: b.id, name: b.name, createdAt: b.createdAt };
    // color: undefined が残る誤りも区別するため、toStrictEqual で比べる
    expect(outcome.changes).toStrictEqual({
      todoCategories: [a, withoutColor, c],
    });
  });

  it("remove は対象だけを消し、残りの順序はそのまま", () => {
    const outcome = todoCategoryOperations.remove(
      context({ data: { todoCategories: threeItems() }, id: b.id }),
    );

    expect(outcome).toEqual({
      status: 200,
      body: { deleted: b.id },
      changes: { todoCategories: [a, c] },
    });
  });

  it.each([
    // 値の上書き（name）とキーの削除（color: null）の両方の経路で、元の要素を書き換えないことを確かめる
    [
      "update",
      (items: ReturnType<typeof threeItems>) =>
        todoCategoryOperations.update(
          context({
            data: { todoCategories: items },
            id: b.id,
            body: { name: "家事", color: null },
          }),
        ),
    ],
    [
      "remove",
      (items: ReturnType<typeof threeItems>) =>
        todoCategoryOperations.remove(
          context({ data: { todoCategories: items }, id: b.id }),
        ),
    ],
  ])("%s は渡した配列とその要素を書き換えない", (_name, run) => {
    const items = threeItems();
    // 渡す配列と同じ参照と比べると自己比較になるので、呼ぶ前の複製と比べる
    const before = structuredClone(items);

    run(items);

    expect(items).toEqual(before);
  });
});
