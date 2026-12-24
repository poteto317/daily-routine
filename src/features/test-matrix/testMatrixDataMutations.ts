import type { DetailTestCase } from "./detailedTestCases";
import type { DetailData } from "./matrixComputations";
import { nextStatus } from "./statusHelpers";
import type { TestCategory, TestField, TestItem } from "./types";

const updateItem = (
  categories: TestCategory[],
  categoryId: string,
  itemId: string,
  update: (item: TestItem) => TestItem,
) =>
  categories.map((category) =>
    category.id === categoryId
      ? {
          ...category,
          items: category.items.map((item) =>
            item.id === itemId ? update(item) : item,
          ),
        }
      : category,
  );

export const updateTestMatrixItemStatus = (
  categories: TestCategory[],
  categoryId: string,
  itemId: string,
  field: TestField,
): TestCategory[] =>
  updateItem(categories, categoryId, itemId, (item) => ({
    ...item,
    [field]: nextStatus(item[field]),
  }));

export const updateTestMatrixItemNote = (
  categories: TestCategory[],
  categoryId: string,
  itemId: string,
  note: string,
): TestCategory[] =>
  updateItem(categories, categoryId, itemId, (item) => ({ ...item, note }));

const updateDetailCase = (
  data: DetailData,
  selectedItemId: string | null,
  caseId: string,
  update: (testCase: DetailTestCase) => DetailTestCase,
): DetailData => {
  if (!selectedItemId) return data;
  const cases = data[selectedItemId] || [];
  return {
    ...data,
    [selectedItemId]: cases.map((testCase) =>
      testCase.id === caseId ? update(testCase) : testCase,
    ),
  };
};

export const updateDetailCaseStatus = (
  detailData: DetailData,
  selectedItemId: string | null,
  caseId: string,
  field: TestField,
): DetailData =>
  updateDetailCase(detailData, selectedItemId, caseId, (testCase) => ({
    ...testCase,
    [field]: nextStatus(testCase[field]),
  }));

export const updateDetailCaseNote = (
  detailData: DetailData,
  selectedItemId: string | null,
  caseId: string,
  note: string,
): DetailData =>
  updateDetailCase(detailData, selectedItemId, caseId, (testCase) => ({
    ...testCase,
    note,
  }));
