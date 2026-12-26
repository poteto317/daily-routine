/** @jest-environment node */
const mockDb = {};
const mockGetApps = jest.fn();
const mockInitializeApp = jest.fn();
const mockGetFirestore = jest.fn(() => mockDb);
const mockOptions = jest.fn();
const mockSync = jest.fn<symbol, [unknown]>(() => Symbol("sync"));
const mockCleanup = jest.fn<symbol, [unknown]>(() => Symbol("cleanup"));
const mockReport = jest.fn<symbol, [unknown]>(() => Symbol("report"));
const mockApi = jest.fn<symbol, [unknown]>(() => Symbol("api"));
const mockScan = jest.fn<symbol, [unknown]>(() => Symbol("scan"));
const mockIdentify = jest.fn<symbol, [unknown]>(() => Symbol("identify"));

jest.mock("firebase-admin/app", () => ({
  getApps: mockGetApps,
  initializeApp: mockInitializeApp,
}));
jest.mock("firebase-admin/firestore", () => ({
  getFirestore: mockGetFirestore,
}));
jest.mock("firebase-admin/messaging", () => ({}));
jest.mock("firebase-functions/options", () => ({
  setGlobalOptions: mockOptions,
}));
jest.mock("../sync", () => ({ syncRoutines: mockSync }));
jest.mock("../notificationCleanup", () => ({
  cleanupNotifications: mockCleanup,
}));
jest.mock("../bugReport/onBugReportCreated", () => ({
  onBugReportCreated: mockReport,
}));
jest.mock("../agentApi/agentApi", () => ({ agentApi: mockApi }));
jest.mock("../budgetReceipt/scanBudgetReceipt", () => ({
  scanBudgetReceipt: mockScan,
}));
jest.mock("../workoutPhoto/identifyWorkoutExercise", () => ({
  identifyWorkoutExercise: mockIdentify,
}));

describe("Firebase Functions の起動", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetApps.mockReturnValue([]);
  });

  it("初回のみ Admin アプリを初期化してから Firestore を取得する", () => {
    jest.isolateModules(() => jest.requireActual("../index"));
    expect(mockInitializeApp).toHaveBeenCalledTimes(1);
    expect(mockGetFirestore).toHaveBeenCalledTimes(1);
    expect(mockInitializeApp.mock.invocationCallOrder[0]).toBeLessThan(
      mockGetFirestore.mock.invocationCallOrder[0],
    );
  });

  it("既存の Admin アプリがあれば再初期化しない", () => {
    mockGetApps.mockReturnValue([{}]);
    jest.isolateModules(() => jest.requireActual("../index"));
    expect(mockInitializeApp).not.toHaveBeenCalled();
    expect(mockGetFirestore).toHaveBeenCalledTimes(1);
  });

  it("上限設定後、同じ DB で作成した関数を対応する名前で公開する", () => {
    jest.isolateModules(() => {
      const entry = jest.requireActual<typeof import("../index")>("../index");
      expect(mockOptions).toHaveBeenCalledWith(
        expect.objectContaining({ maxInstances: 10 }),
      );
      for (const [factory, published] of [
        [mockSync, entry.syncRoutines],
        [mockCleanup, entry.cleanupNotifications],
        [mockReport, entry.onBugReportCreated],
        [mockApi, entry.agentApi],
        [mockScan, entry.scanBudgetReceipt],
        [mockIdentify, entry.identifyWorkoutExercise],
      ] as const) {
        expect(factory).toHaveBeenCalledTimes(1);
        expect(mockOptions.mock.invocationCallOrder[0]).toBeLessThan(
          factory.mock.invocationCallOrder[0],
        );
        expect(factory.mock.calls[0][0]).toBe(mockDb);
        expect(published).toBe(factory.mock.results[0].value);
      }
    });
  });
});
