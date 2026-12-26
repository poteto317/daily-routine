# テストアカウントのログインをローカル擬似認証だけにする 設計書

対象: スクラムかんばん #139

## 目的

「テストアカウントでログイン」を、文書どおりローカル擬似認証だけで使えるようにする。Firebase を設定した環境では、ボタンも注記も出さず、呼ばれても Firebase へ問い合わせない。

## 現状

- `LoginPage` は `onTestLogin` を常に渡し、注記 `testAccountHint` も常に出す。
- `signInAsTestUser`（`src/services/authService.ts`）は、Firebase 設定時に固定のメールアドレスとパスワードで Firebase Authentication へログインし、アカウントが無ければ作成する。
- `docs/04-reference/features.md` と画面の注記は「ローカル擬似認証専用」としていて、実装と食い違う。

## 決めたこと

1. **表示。** `LoginPage` の `isLocalMode` を、処理側と同じ `shouldUseLocalAuth()`（Firebase 未設定で、ローカル認証が有効）で決め、真のときだけ、ボタンと `testAccountHint` を出す。偽なら `onTestLogin` に `null` を渡す（`LoginAlternativeActions` は対応済み）。設定が無くログインできない環境でも出さない。
2. **処理。** `signInAsTestUser` は、`shouldUseLocalAuth()` が真ならローカルのテスト利用者を作り、偽なら `src/services/locales/ja.json` の `authService.testAccountLocalOnly`（「テストアカウントはローカル擬似認証でだけ使えます。」）のエラーを投げる。この文言は呼び出し元とログ向けで、画面が出す `testLoginFailed` は変えない。Firebase の関数は呼ばない。自動作成と、そのためのエラーコードの判定は削除する。
3. **パスワードの削除。** ローカル擬似認証はパスワードを見ないので、`appConfig.auth.testAccount.password` と、注記・文書のパスワードを消す。メールアドレスは、ローカルの利用者の表示と uid に使うので残す。
4. **変えないもの。** ローカルのテスト利用者の uid（`local-test-test-example-com`）、メール・匿名のログイン、`AuthContext` の公開する関数の名前と型。テストマトリクスの項目 ID（1-4）と、詳細ケースの件数。
5. **文書。** `architecture.md` と `features.md` を新しい動作に合わせる。テストマトリクスは `src/features/test-matrix/detailed-test-cases/group-01-04.ts` の 1-4 のケースを直す（自動作成とクラウド同期の説明をやめ、ローカルの保存だけを書く）。保存した結果はケースの ID に結び付くので、内容が変わる 1-4-1〜1-4-3 は 1-4-5〜1-4-7 に替え、以前の結果とメモを引き継がない。内容が同じ 1-4-4 は引き継ぐ。保存済みの文言が優先される `initialData.ts` の `label` は変えない。`docs/03-testing/test-matrix.md` の 1-4 は備考に「ローカル擬似認証のときだけ表示」と足す。`README.md` と `ONBOARDING.md` の手順は、Firebase 未設定の開発環境の説明なので変えない。

## 受け入れ条件

- Firebase 設定時（ローカル認証のフラグの値によらない）: ボタンも注記も出ない。匿名ログインとメールのログインは今までどおり使える。
- Firebase 設定時に `signInAsTestUser` を呼ぶとエラーになり、`signInWithEmailAndPassword` と `createUserWithEmailAndPassword` は呼ばれない。
- Firebase 未設定でローカル認証が無効: ボタンも注記も出ず、`signInAsTestUser` はエラーになる。
- ローカル擬似認証: ボタンと注記が出て、今までと同じ uid でログインできる。

## テスト

- `LoginPage.test.tsx`: ローカル擬似認証、Firebase 設定済み（フラグ無効・有効の両方）、設定なし、の 4 通りで、ボタンと注記の有無を確かめる。Firebase 設定済みでは「匿名でログイン」が有効なことも確かめる。
- `authService.firebase.test.ts`: 自動作成のテスト 7 件を、エラーになり Firebase を呼ばないことのテスト 1 件に置き換える。
- `authService.local.test.ts`: ローカル認証が無効のときのテスト名と期待値を新しい文言にする。Firebase 設定済みでフラグも有効なとき、エラーになりローカルの利用者を作らないことを足す。
- `AuthContext.testUser.test.tsx`: 既存の 2 件を、Firebase 設定時にエラーが呼び出し元へ届き、Firebase を呼ばないことを確かめる 1 件に置き換える。

## 影響と残る作業

- 配布後は、このボタンでログインしていた人は同じ方法でログインできない。ログイン済みのセッションは、この変更では切れない。
- 画面と処理を直しても、認証サービス側に既にあるアカウントは変わらない。有無の確認と無効化は、管理者が Firebase Console で行う（削除ではなく無効化。削除すると、同じメールアドレスで登録し直せるため）。この作業が終わるまで、#139 の対処は完了しない。
