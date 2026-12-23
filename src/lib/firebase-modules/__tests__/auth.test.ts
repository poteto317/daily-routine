import { signInAnonymously, type Auth, type User } from "firebase/auth";
import { getAuthInstance, getSignedInUser } from "../auth";
import { getFirebaseState } from "../state";

let mockIsFirebaseConfigured = true;

jest.mock("firebase/auth", () => ({
  signInAnonymously: jest.fn(),
}));

jest.mock("../config", () => ({
  get isFirebaseConfigured() {
    return mockIsFirebaseConfigured;
  },
}));

jest.mock("../state", () => ({
  getFirebaseState: jest.fn(),
}));

const mockSignInAnonymously = signInAnonymously as jest.MockedFunction<
  typeof signInAnonymously
>;
const mockGetFirebaseState = getFirebaseState as jest.MockedFunction<
  typeof getFirebaseState
>;

/** auth だけを差し替えた Firebase の状態にする */
const useAuthState = (auth: Auth | null) => {
  mockGetFirebaseState.mockReturnValue({
    app: null,
    messaging: null,
    firestore: null,
    storage: null,
    auth,
  });
};

describe("getSignedInUser", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFirebaseConfigured = true;
  });

  it("Firebase の設定が不完全なら configuration-not-found を投げる", async () => {
    mockIsFirebaseConfigured = false;
    useAuthState({ currentUser: null } as Auth);

    await expect(getSignedInUser()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "auth/configuration-not-found",
      message: "クラウド設定が不完全です",
    });
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it("Auth が未初期化なら auth-not-available を投げる", async () => {
    useAuthState(null);

    await expect(getSignedInUser()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "auth-not-available",
      message: "認証機能が初期化されていません",
    });
  });

  it("照会が終わるまで待ち、終わったらログイン中のユーザーを返す", async () => {
    let finish!: () => void;
    const currentUser = { uid: "existing" } as User;
    const auth = {
      currentUser: null as User | null,
      authStateReady: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    };
    useAuthState(auth as unknown as Auth);

    const settled = jest.fn();
    const result = getSignedInUser();
    void result.then(settled, settled);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).not.toHaveBeenCalled();

    auth.currentUser = currentUser;
    finish();
    await expect(result).resolves.toBe(currentUser);
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it("未ログインならエラーにし、匿名ログインしない", async () => {
    useAuthState({
      currentUser: null,
      authStateReady: async () => {},
    } as unknown as Auth);

    await expect(getSignedInUser()).rejects.toMatchObject({
      name: "FirebaseError",
      code: "auth/no-current-user",
      message: "ログインしていません",
    });
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });
});

describe("getAuthInstance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("初期化済みの Auth を返す", () => {
    const auth = { currentUser: null } as Auth;
    useAuthState(auth);

    expect(getAuthInstance()).toBe(auth);
  });

  it("Auth が未初期化なら auth-not-available を投げる", () => {
    useAuthState(null);

    expect(() => getAuthInstance()).toThrow(
      expect.objectContaining({
        name: "FirebaseError",
        code: "auth-not-available",
      }),
    );
  });
});
