# 不具合報告の匿名アカウント作り直しによる日次上限回避を防ぐ 設計書

## 背景

不具合報告の日次上限（ユーザー別 5 件 / プロジェクト全体 50 件）は Cloud Functions の `claimBugReportProcessing` だけで見ている。Firestore の `bugReports` 作成ルールは「認証済みなら可」で、匿名サインインも通る。匿名アカウントをサインアウトして作り直すと UID が変わり、ユーザー別枠だけを回避できる。全体枠は残るが、作成と関数起動は全体枠到達後も続く。

関連: かんばん [#50](https://scrum-board-ajs5phscdq-an.a.run.app/items/50?project=8)。既存の処理枠設計は `docs/superpowers/specs/2026-11-22-bug-report-quotas-design.md`。

## 決めたこと

1. **主対策は「報告作成を非匿名アカウント必須」にする。** クライアントの `setDoc`、将来の画像用 callable、ルール、Functions の各層で匿名を拒否する。匿名の作り直しでは報告を送れなくなり、完了条件（匿名を作り直しても全体枠を使い切れない）を満たす。
2. **匿名判定は層ごとに次の正本に従う（互いに矛盾させない）。**
   - **Firestore rules:** `request.auth.token.firebase.sign_in_provider != 'anonymous'`
   - **クライアント（Firebase `User`）:** `user.isAnonymous === true` なら拒否。未ログインも拒否（匿名への自動サインインはしない）
   - **Callable（Auth コンテキストあり）:** デコード済みトークンの `firebase.sign_in_provider === 'anonymous'` なら拒否
   - **onCreate トリガ（クライアントトークン無し）:** Admin `getUser(uid)` の結果が「`providerData.length === 0` かつ `email` が無い」なら匿名として拒否。ユーザー未存在・`getUser` 失敗も同様に拒否（fail-closed）
3. **サーバー拒否時の `errorCode` は `anonymous_not_allowed` に固定する。** `quota_exceeded` と区別する。拒否は必ず `claimBugReportProcessing` より前に行い、予算ドキュメントは更新しない。
4. **App Check は今回入れない。** 切り出し先: [#76](https://scrum-board-ajs5phscdq-an.a.run.app/items/76?project=8)。
5. **`AuthGuard` は変更しない。** 匿名でもアプリ全体には入れる。拒否は **報告ページの UI** と **`submitBugReport`** だけが行う。ログイン画面の匿名ボタンは他機能用に残す。
6. **ローカル擬似認証のみの環境は今回の対象外。** Firebase 未設定時は現状どおり `getOrCreateUser` が失敗し報告できない。本変更でローカル専用の報告経路は新設しない。
7. **オープンなメール新規登録による UID 作り直しは今回の範囲外。**
8. **全体 50 件枠とユーザー 5 件枠の数値・UTC 日境界は変えない。**

## 変更方針

### Firestore rules（L-021）

`bugReports` の `allow create` に次を追加する。

- `request.auth.token.firebase.sign_in_provider != 'anonymous'`

既存の uid / status / フィールド検査はそのまま。`rulesConsistency` テストで文言を固定する。

### クライアント

- `submitBugReport` は現在の Firebase ユーザーを取る。未ログイン、または `isAnonymous === true` のときは `setDoc` / callable を呼ばず、**Promise を reject**する（成功 resolve や void 成功は禁止。L-001）。`getOrCreateUser()` による匿名自動サインインは報告経路では使わない。
- `BugReportPage` は匿名時に送信フォームを使えなくし、メール等でのログインを案内する。匿名／未ログインで送信を試みた場合も成功表示・入力消去をしないことをテストで固定する。
- `AuthGuard` は触らない。

### Cloud Functions

- `processBugReport`（またはその直前）で決めたこと 2 のトリガ判定を行い、匿名・未存在・取得失敗なら `status: error` / `errorCode: anonymous_not_allowed` にして終わる。
- 画像 callable（ソース）でも callable 用の判定を入れる（未デプロイでもソースとテストを揃える）。

### テスト

- ルール文字列に `sign_in_provider` / `anonymous` 拒否があること（`rulesConsistency`）。
- クライアント: 匿名・未ログインでは `setDoc` / callable を呼ばない。
- Functions: 匿名相当・ユーザー未存在では枠を消費せず `anonymous_not_allowed`。
- 非匿名ユーザーの既存成功パスは壊さない。
- 「新しい匿名 UID でも報告作成できない」ことをクライアントまたはルール／関数のテストで固定する。

## 代替（採らない）

| 案 | 理由 |
|---|---|
| App Check のみ | 正規アプリ内の匿名作り直しを止められない |
| callable + IP 制限のみ | NAT / VPN で衝突・回避しやすく、ルール create を残すとすり抜けうる |
| 確認済みメール必須 | 今回の完了条件より摩擦が大きい |

## 受け入れ条件

1. Firebase の匿名ユーザーでは不具合報告を作成できない（UI とクライアント API）。
2. Firestore ルールが匿名の create を拒否する。
3. ドキュメントが作られても、Functions は枠を消費せず `anonymous_not_allowed` で拒否する（ユーザー未存在・取得失敗も同じ）。
4. 非匿名の Firebase ログインでは従来どおり報告でき、ユーザー / プロジェクト日次枠が効く。
5. 検証手順: 匿名作成 → 報告失敗 → サインアウト → 別匿名 → 再び失敗、をテストで確認できる。

## 気をつける知見

- **L-021**: ルールの create 条件を十分に検査し、consistency テストで固定する。
- **L-462**: ローカル擬似認証フォールバックの既存前提を壊さない（今回は対象外のまま）。
- **L-001**: 匿名拒否は呼び出し元に成否が伝わること（黙って成功にしない）。
