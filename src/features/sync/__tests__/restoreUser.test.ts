import {
  mockGetDoc,
  mockGetSignedInUser,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import { getCurrentUserId, setCurrentUserId } from "@/lib/storage/core";
import { saveRoutines } from "@/features/routine/storage";
import { regular } from "@/features/shopping/__fixtures__/shopping";
import { saveShoppingItems } from "@/features/shopping/storage";
import { downloadFromFirestore, applySyncSnapshot } from "../sync";
import { createSyncDataFixture } from "./sync.test.fixtures";
import { createExistingSyncSnapshotDocFixture } from "./syncSnapshot.test.fixtures";

beforeEach(() => {
  setupSyncTestEnvironment();
  setCurrentUserId("user-1");
});
afterEach(() => setCurrentUserId(null));

const data = createSyncDataFixture({ shoppingItems: [regular] });

describe.each([
  [
    "最新データ",
    () => downloadFromFirestore({ reload: false }),
    "download-failed",
  ],
  ["同期履歴", () => applySyncSnapshot("snapshot-1"), "snapshot-apply-failed"],
] as const)(
  "%sの復元を開始した利用者と保存先を照合する",
  (_, restore, code) => {
    it.each(["user-2", null])(
      "受信中に利用者が %s に変わったら購入履歴も他の項目も書き込まない",
      async (next) => {
        const response =
          code === "download-failed"
            ? { exists: () => true, data: () => data }
            : createExistingSyncSnapshotDocFixture({ data });
        mockGetDoc.mockImplementation(async () => {
          await Promise.resolve();
          setCurrentUserId(next);
          return response as never;
        });
        await expect(restore()).rejects.toMatchObject({ code });
        expect(mockGetDoc).toHaveBeenCalled();
        expect(getCurrentUserId()).toBe(next);
        expect(saveRoutines).not.toHaveBeenCalled();
        expect(saveShoppingItems).not.toHaveBeenCalled();
        for (const prefix of ["", "user:user-2:"]) {
          for (const key of [
            "shopping-items",
            "synced-content-hash",
            "local-data-updated-at",
          ]) {
            expect(localStorage.getItem(prefix + key)).toBeNull();
          }
        }
      },
    );
    it("認証中に利用者が切り替わったら、切り替え先への復元を始めない", async () => {
      mockGetSignedInUser.mockImplementationOnce(async () => {
        setCurrentUserId("user-2");
        return { uid: "user-2" } as never;
      });
      mockGetDoc.mockResolvedValue({ exists: () => false } as never);
      await expect(restore()).rejects.toMatchObject({ code });
      expect(mockGetDoc).not.toHaveBeenCalled();
      expect(getCurrentUserId()).toBe("user-2");
      expect(saveShoppingItems).not.toHaveBeenCalled();
    });
  },
);
