# テストアカウントのログインをローカル擬似認証だけにする 実装プラン

設計書: `docs/superpowers/specs/2026-12-26-test-login-local-only-design.md`（スクラムかんばん #139）

気をつける知見: L-462（擬似認証の切り替え条件）、L-060（組み立て役の配線漏れ）、L-203（古い説明の残り）、L-7679（決めた分岐のテスト）

各タスクは、先にテストを直して失敗を確かめてから実装する。各タスクの終わりで型チェックと対象のテストが通る。

## Task 1: `signInAsTestUser` をローカル擬似認証だけにする

ファイル: `src/services/authService.ts`、`src/services/locales/ja.json`、`src/config/index.ts`、`src/config/locales/ja.json`、`src/services/__tests__/authService.firebase.test.ts`、`src/services/__tests__/authService.local.test.ts`、`src/features/auth/context/__tests__/AuthContext.testUser.test.tsx`

- [ ] `src/services/locales/ja.json` の `authService` に `"testAccountLocalOnly": "テストアカウントはローカル擬似認証でだけ使えます。"` を足す。テストより先に足す（文言が `undefined` だと、`toThrow` がどのエラーでも通るため）。
- [ ] `authService.firebase.test.ts`: `signInAsTestUser` のテスト 7 件を、次の 1 件に置き換える。`texts`（`../locales/ja.json`）を import する。

  ```ts
  it("テストアカウントのログインは Firebase を呼ばずに失敗する", async () => {
    const mod = await import("../authService");

    await expect(mod.signInAsTestUser()).rejects.toThrow(
      texts.authService.testAccountLocalOnly,
    );
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });
  ```

- [ ] `authService.local.test.ts`: ローカル認証が無効のテストの名前と、テストアカウントの期待値を `testAccountLocalOnly` に直す。`mockIsFirebaseConfigured = true` でフラグも `true` のとき、`testAccountLocalOnly` で失敗し `getLocalAuthUser()` が `null` のままのテストを足す。
- [ ] `AuthContext.testUser.test.tsx`: 既存の 2 件を、`signInAsTestUser` が `testAccountLocalOnly` で失敗し、`mockSignInWithEmailAndPassword` と `mockCreateUserWithEmailAndPassword` が呼ばれない 1 件に置き換える。
- [ ] 実行して失敗を確かめる: `npm test -- src/services src/features/auth/context`。`authService.local.test.ts` の 2 件も、文言の違いで失敗することを見る。
- [ ] `authService.ts`: `TEST_ACCOUNT`・`TEST_ACCOUNT_MISSING_CODES`・`isTestAccountMissingError` を消し、次にする。

  ```ts
  /** テストアカウントでログインする。ローカル擬似認証専用で、Firebase には問い合わせない */
  export const signInAsTestUser = async () => {
    if (!shouldUseLocalAuth()) {
      throw new Error(texts.authService.testAccountLocalOnly);
    }
    signInLocalTestUser(appConfig.auth.testAccount.email);
  };
  ```

- [ ] `src/config/index.ts` の型と `src/config/locales/ja.json` から `testAccount.password` を消す。
- [ ] 確認: 上のテストと `npm run typecheck` が通る。

## Task 2: ボタンと注記をローカル擬似認証のときだけ出す

ファイル: `src/features/auth/login/LoginPage.tsx`、`src/features/auth/login/locales/ja.json`、`src/features/auth/login/__tests__/LoginPage.test.tsx`

- [ ] `LoginPage.test.tsx`: 先頭に `const mockHandleTestLogin = jest.fn();` を置き、モックの `handleTestLogin` を `() => mockHandleTestLogin()` にする。`beforeEach` で `mockClear()` を呼ぶ。`fireEvent` を import する。4 通りの状態を確かめる。
  - ローカル擬似認証: ボタンが有効で、注記（`testAccountHint`）が出る。ボタンを押すと `handleTestLogin` が呼ばれる。
  - Firebase 設定済み（フラグ無効・有効の `it.each`）: ボタンも注記も無く、「ログイン」と「匿名でログイン」が有効。
  - 設定なし: ボタンも注記も無く、「匿名でログイン」が無効。
- [ ] 実行して失敗を確かめる: `npm test -- src/features/auth/login`
- [ ] `LoginPage.tsx`: `onTestLogin={isLocalMode ? state.handleTestLogin : null}` にし、`testAccountHint` の段落を `isLocalMode &&` で囲む。冒頭の説明に、テストアカウントはローカル擬似認証のときだけと書く。
- [ ] `testAccountHint` を `※ テストアカウント（test@example.com）はローカル擬似認証専用です` にする。
- [ ] 確認: 上のテストが通る。

## Task 3: 文書とテストマトリクスを合わせる

ファイル: `docs/02-development/architecture.md`、`docs/04-reference/features.md`、`docs/03-testing/test-matrix.md`、`src/features/test-matrix/detailed-test-cases/group-01-04.ts`

- [ ] `architecture.md` の `authService.ts` の行: テストアカウントはローカル擬似認証専用で、それ以外では Firebase を呼ばずにエラーにする、と直す。
- [ ] `features.md`: パスワードを消し、ボタンはローカル擬似認証のときだけ出ると書く。
- [ ] `test-matrix.md` の 1-4 の備考に「ローカル擬似認証のときだけ表示」と書く。
- [ ] `group-01-04.ts` の 1-4（内容が変わる 1-4-1〜1-4-3 は 1-4-5〜1-4-7 に替え、以前の結果を引き継がない）:

  | ID    | scenario                                       | expected                                             |
  | ----- | ---------------------------------------------- | ---------------------------------------------------- |
  | 1-4-5 | ローカル擬似認証でテストアカウントボタンを押下 | ローカルのテスト利用者でログインし、ホーム画面に遷移 |
  | 1-4-6 | Firebase 設定時にログイン画面を表示            | テストアカウントのボタンも注記も表示されない         |
  | 1-4-7 | テストアカウントでデータを作成                 | ブラウザに保存され、クラウドには同期されない         |
  | 1-4-4 | テストアカウントでログアウト後、再ログイン     | 以前のデータが保持されている                         |

- [ ] 確認: 消した `testAccount.password` の値を `git grep` で探し、リポジトリ全体で 0 件。`npm test -- src/features/test-matrix` が通る。

## 最後の確認

- [ ] 全テスト、lint、`tailwind:scan`、型チェック（ルートと functions）、build、`verify:csp-nonce`、`verify:sw-precache`
- [ ] 変更後の本番ビルドを、ローカル擬似認証ありとなしで開き、ボタンの有無を実際のブラウザで見る
