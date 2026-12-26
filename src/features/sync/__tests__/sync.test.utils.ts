import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import * as firestore from "firebase/firestore";
import * as firebaseLib from "@/lib/firebase";
import { setCurrentUserId } from "@/lib/storage/core";
import { resetUploadEchoForTests } from "../sync/pendingUploadEcho";
import * as shoppingStorage from "@/features/shopping/storage";
import * as todoListsStorage from "@/features/todo-lists/storage";

jest.mock("firebase/firestore", () => {
  const setDoc = jest.fn();
  const deleteDoc = jest.fn();
  const getDoc = jest.fn();
  const getDocs = jest.fn();
  return {
    collection: jest.fn(),
    deleteDoc,
    doc: jest.fn(),
    getDoc,
    getDocs,
    getDocFromServer: async (ref: unknown) => ({
      metadata: { hasPendingWrites: false },
      ...(await getDoc(ref)),
    }),
    // 本物の応答には必ず metadata がある。指定の無い文書は、サーバーに届いた物として扱う
    getDocsFromServer: async (target: unknown) => {
      const result = await getDocs(target);
      return {
        docs: result.docs.map((entry: object) => ({
          metadata: { hasPendingWrites: false },
          ...entry,
        })),
      };
    },
    // 書いた内容はためておき、最後に setDoc / deleteDoc の呼び出しにする。
    // まとめての反映と競合は、snapshotRoundTrip.integration.test.ts の代役で確かめる
    runTransaction: jest.fn(
      async (
        _db: unknown,
        update: (transaction: unknown) => Promise<unknown>,
      ) => {
        const writes: Array<() => unknown> = [];
        const result = await update({
          get: async (ref: unknown) => {
            if (writes.length > 0) throw new Error("書き込みの後は読めない");
            return {
              metadata: { hasPendingWrites: false },
              ...(await getDoc(ref)),
            };
          },
          set: (ref: unknown, data: unknown) => {
            writes.push(() => setDoc(ref, data));
          },
          delete: (ref: unknown) => {
            writes.push(() => deleteDoc(ref));
          },
        });
        for (const write of writes) await write();
        return result;
      },
    ),
    limit: jest.fn((count: number) => ({ limit: count })),
    orderBy: jest.fn(),
    setDoc,
    query: jest.fn(),
    onSnapshot: jest.fn(),
    serverTimestamp: jest.fn(() => "server-timestamp"),
    // 本物のバッチは 1 回で確定するが、書いた内容を setDoc / deleteDoc の呼び出しで確かめられるようにする
    writeBatch: jest.fn(() => {
      const sets: Array<[unknown, unknown]> = [];
      const deletes: unknown[] = [];
      return {
        set: (ref: unknown, data: unknown) => {
          sets.push([ref, data]);
        },
        delete: (ref: unknown) => {
          deletes.push(ref);
        },
        commit: async () => {
          for (const [ref, data] of sets) {
            await setDoc(ref, data);
          }
          for (const ref of deletes) {
            await deleteDoc(ref);
          }
        },
      };
    }),
  };
});

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: jest.fn(),
}));

jest.mock("@/lib/firebase", () => {
  class MockFirebaseError extends Error {
    code: string;

    constructor(message: string, code: string) {
      super(message);
      this.name = "FirebaseError";
      this.code = code;
    }
  }

  return {
    getSignedInUser: jest.fn(),
    getAuthInstance: jest.fn(() => ({ currentUser: null })),
    FirebaseError: MockFirebaseError,
  };
});

jest.mock("@/features/routine/storage");
jest.mock("@/features/settings/storage");
jest.mock("@/features/pomodoro/storage");
jest.mock("@/features/work-tracker/storage");
jest.mock("@/features/weight-tracker/storage");
jest.mock("@/features/workout-tracker/storage");
jest.mock("@/features/journal/storage");
jest.mock("@/features/budget/storage");
jest.mock("@/features/meal/storage");
jest.mock("@/features/preset/storage");
jest.mock("@/features/shopping/storage");
jest.mock("@/features/todo-lists/storage");

export const mockDoc = firestore.doc as jest.MockedFunction<
  typeof firestore.doc
>;
export const mockCollection = firestore.collection as jest.MockedFunction<
  typeof firestore.collection
>;
export const mockGetDoc = firestore.getDoc as jest.MockedFunction<
  typeof firestore.getDoc
>;
export const mockGetDocs = firestore.getDocs as jest.MockedFunction<
  typeof firestore.getDocs
>;
export const mockDeleteDoc = firestore.deleteDoc as jest.MockedFunction<
  typeof firestore.deleteDoc
>;
export const mockSetDoc = firestore.setDoc as jest.MockedFunction<
  typeof firestore.setDoc
>;
export const mockRunTransaction =
  firestore.runTransaction as jest.MockedFunction<
    typeof firestore.runTransaction
  >;
export const mockWriteBatch = firestore.writeBatch as jest.MockedFunction<
  typeof firestore.writeBatch
>;
export const mockOrderBy = firestore.orderBy as jest.MockedFunction<
  typeof firestore.orderBy
>;
export const mockQuery = firestore.query as jest.MockedFunction<
  typeof firestore.query
>;
export const mockServerTimestamp =
  firestore.serverTimestamp as jest.MockedFunction<
    typeof firestore.serverTimestamp
  >;
export const mockGetFirestoreInstance =
  getFirestoreInstance as jest.MockedFunction<typeof getFirestoreInstance>;
export const mockGetSignedInUser =
  firebaseLib.getSignedInUser as jest.MockedFunction<
    typeof firebaseLib.getSignedInUser
  >;

export const mockExistingSyncDocument = (data: unknown): void => {
  mockGetDoc.mockResolvedValue({
    exists: () => true,
    data: () => data,
  } as never);
};

export const mockMissingSyncDocument = (): void => {
  mockGetDoc.mockResolvedValue({
    exists: () => false,
  } as never);
};

export const setupSyncTestEnvironment = (): void => {
  setCurrentUserId(null);
  resetUploadEchoForTests();
  jest.clearAllMocks();
  localStorage.clear();
  mockGetSignedInUser.mockResolvedValue({ uid: "user-1" } as never);
  mockGetFirestoreInstance.mockReturnValue({} as never);
  mockCollection.mockImplementation((...args) => {
    const path = args.slice(1).join("/");
    return { path } as never;
  });
  mockDoc.mockImplementation(
    (refOrFirestore: unknown, ...segments: string[]) => {
      if (
        typeof refOrFirestore === "object" &&
        refOrFirestore !== null &&
        "path" in refOrFirestore
      ) {
        const basePath = String((refOrFirestore as { path: string }).path);
        if (segments.length === 0) {
          return {
            id: "generated-snapshot-id",
            path: `${basePath}/generated-snapshot-id`,
          } as never;
        }

        return {
          id: segments[segments.length - 1],
          path: `${basePath}/${segments.join("/")}`,
        } as never;
      }

      return {
        id: segments[segments.length - 1] ?? "user-1",
        path: segments.join("/"),
      } as never;
    },
  );
  mockOrderBy.mockImplementation(
    (fieldPath, directionStr) =>
      ({
        fieldPath,
        directionStr,
      }) as never,
  );
  mockQuery.mockImplementation((queryRef, ...constraints) => {
    const path =
      typeof queryRef === "object" && queryRef !== null && "path" in queryRef
        ? String((queryRef as { path: string }).path)
        : "";

    return {
      path,
      constraints,
    } as never;
  });
  mockSetDoc.mockResolvedValue(undefined as never);
  mockGetDoc.mockResolvedValue({
    exists: () => false,
    data: () => undefined,
  } as never);
  mockGetDocs.mockResolvedValue({ docs: [] } as never);
  mockDeleteDoc.mockResolvedValue(undefined as never);
  mockServerTimestamp.mockReturnValue("server-timestamp" as never);
  jest.mocked(shoppingStorage.readShoppingItems).mockReturnValue([]);
  (todoListsStorage.getTodoLists as jest.Mock).mockReturnValue([]);
  (todoListsStorage.getTodoCategories as jest.Mock).mockReturnValue([]);
};
