/** @jest-environment node */
import fs from "node:fs";
import path from "node:path";
import type { ResourceName } from "../operations";
import { fieldsForResource } from "../resourceFields";

const OPERATIONS_DIR = path.join(__dirname, "../operations");

const RESOURCE_NAMES: ResourceName[] = [
  "categories",
  "incomeItems",
  "expenseItems",
  "expenses",
  "journalEntries",
  "workoutExercises",
  "workoutRecords",
  "todoLists",
  "todoItems",
  "todoCategories",
];

/** 設計表の読取キー ∪ 変更キー（書き込み時の lastModified は含めない） */
const EXPECTED: Record<ResourceName, readonly string[]> = {
  categories: ["budgetCategories"],
  incomeItems: ["budgetIncomeItems"],
  expenseItems: ["budgetExpenseItems"],
  expenses: ["budgetData", "budgetCategories"],
  journalEntries: ["journalHistory"],
  workoutExercises: ["workoutExercises"],
  workoutRecords: ["workoutRecordHistory", "workoutExercises"],
  todoLists: ["todoLists"],
  todoItems: ["todoLists", "todoCategories"],
  todoCategories: ["todoCategories"],
};

const readSource = (relativePath: string): string =>
  fs.readFileSync(path.join(OPERATIONS_DIR, relativePath), "utf8");

const listSources = (relativeDir: string): string[] =>
  fs
    .readdirSync(path.join(OPERATIONS_DIR, relativeDir))
    .filter((name) => name.endsWith(".ts"))
    .map((name) => readSource(path.join(relativeDir, name)));

const sliceExport = (
  source: string,
  exportName: string,
  nextExportName: string | null,
): string => {
  const start = source.indexOf(`export const ${exportName}`);
  if (start < 0) throw new Error(`missing export ${exportName}`);
  const end =
    nextExportName === null
      ? source.length
      : source.indexOf(`export const ${nextExportName}`, start + 1);
  return source.slice(start, end < 0 ? source.length : end);
};

const loadConstants = (sources: readonly string[]): Map<string, string> => {
  const constants = new Map<string, string>();
  const pattern = /export const ([A-Z][A-Z0-9_]*)\s*=\s*"([^"]+)"/g;
  for (const source of sources) {
    for (const match of source.matchAll(pattern)) {
      constants.set(match[1], match[2]);
    }
  }
  return constants;
};

/** readArray / readObject のフィールドと、simple collection の field 指定を集める */
const extractSyncFields = (
  source: string,
  constants: Map<string, string>,
): string[] => {
  const keys = new Set<string>();
  const addLiteral = (pattern: RegExp) => {
    for (const match of source.matchAll(pattern)) keys.add(match[1]);
  };
  const addConstant = (pattern: RegExp) => {
    for (const match of source.matchAll(pattern)) {
      const value = constants.get(match[1]);
      if (value) keys.add(value);
    }
  };
  addLiteral(/read(?:Array|Object)(?:<[^>\n]*>)?\(\s*[^,\n]+,\s*"([^"]+)"/g);
  addConstant(
    /read(?:Array|Object)(?:<[^>\n]*>)?\(\s*[^,\n]+,\s*([A-Z][A-Z0-9_]*)\s*\)/g,
  );
  addLiteral(/field:\s*"([^"]+)"/g);
  addConstant(/field:\s*([A-Z][A-Z0-9_]*)/g);
  addLiteral(
    /\b(budgetCategories|budgetIncomeItems|budgetExpenseItems|budgetData|journalHistory|workoutExercises|workoutRecordHistory|todoLists|todoCategories)\s*:/g,
  );
  return [...keys];
};

const budgetCollections = readSource("budgetCollections.ts");
const allOperationSources = [
  budgetCollections,
  ...listSources("expenses"),
  ...listSources("journal"),
  ...listSources("workout"),
  ...listSources("todo"),
];
const constants = loadConstants(allOperationSources);

const RESOURCE_SOURCES: Record<ResourceName, string[]> = {
  categories: [
    sliceExport(
      budgetCollections,
      "categoryOperations",
      "incomeItemOperations",
    ),
  ],
  incomeItems: [
    sliceExport(
      budgetCollections,
      "incomeItemOperations",
      "expenseItemOperations",
    ),
  ],
  expenseItems: [sliceExport(budgetCollections, "expenseItemOperations", null)],
  expenses: listSources("expenses"),
  journalEntries: listSources("journal"),
  workoutExercises: listSources("workout").filter((source) =>
    source.includes("workoutExercises"),
  ),
  workoutRecords: [
    ...listSources("workout").filter(
      (source) =>
        source.includes("workoutRecord") || source.includes("resolveExercise"),
    ),
  ],
  todoLists: [readSource("todo/todoStore.ts"), ...listSources("todo")].filter(
    (source, index, sources) =>
      sources.indexOf(source) === index &&
      (source.includes("TODO_LISTS_FIELD") || source.includes("todoLists")),
  ),
  todoItems: [
    readSource("todo/todoStore.ts"),
    readSource("todo/todoCategoryRule.ts"),
    readSource("todo/todoItemOperations.ts"),
  ],
  todoCategories: [readSource("todo/todoCategoryOperations.ts")],
};

describe("fieldsForResource", () => {
  it.each(RESOURCE_NAMES)("%s は設計表の読取∪変更キーを返す", (resource) => {
    expect(fieldsForResource(resource)).toEqual([...EXPECTED[resource]]);
  });

  it("expenses は検証用の budgetCategories を含む", () => {
    expect(fieldsForResource("expenses")).toEqual(
      expect.arrayContaining(["budgetCategories"]),
    );
  });

  it("workoutRecords は検証用の workoutExercises を含む", () => {
    expect(fieldsForResource("workoutRecords")).toEqual(
      expect.arrayContaining(["workoutExercises"]),
    );
  });

  it("todoItems は検証用の todoCategories を含む", () => {
    expect(fieldsForResource("todoItems")).toEqual(
      expect.arrayContaining(["todoCategories"]),
    );
  });

  it("operations の実読取・変更キーはフィールド表の部分集合", () => {
    for (const resource of RESOURCE_NAMES) {
      const used = RESOURCE_SOURCES[resource].flatMap((source) =>
        extractSyncFields(source, constants),
      );
      const allowed = fieldsForResource(resource);
      expect(used.length).toBeGreaterThan(0);
      for (const key of used) {
        expect(allowed).toContain(key);
      }
    }
  });
});
