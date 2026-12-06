# 不具合報告の画像添付を、公開フラグが有効なときだけ使えるようにする（設計）

- 対象カード: スクラムかんばん #33「画像を添えた不具合報告が、デプロイしていない Functions（submitBugReportWithImages）を呼ぶ」
- 日付: 2026-12-06

## 背景

- コミット e0b0b5d4 で、Storage バケットが未整備のため、画像系の 3 関数（`submitBugReportWithImages`・`cleanupExpiredBugReportImages`・`cleanupLateBugReportImage`）を `firebase-functions/src/index.ts` からエクスポートしないようにした。それまでの「既定のバケットがあるときだけエクスポートする」条件も消え、いまは常にエクスポートしない。
- 一方、Web クライアントは変わっていない。報告フォームは画像選択（`BugReportImagePicker`）を表示し、画像が 1 枚以上あると `src/features/bug-report/api.ts` が `httpsCallable(functions, "submitBugReportWithImages")` を呼ぶ。関数がデプロイされていないので、この呼び出しは失敗し、利用者には汎用の送信エラーが出て、報告は作られない。
- 文書（`docs/01-getting-started/SETUP_CHECKLIST.md`・`firebase-functions/README.md`・`docs/04-reference/features.md`）は「既定のバケットがあるときは 3 関数もエクスポートする」のままで、実装と合っていない。なお同じ一覧は、コミット 103429ce でエクスポートをやめた `checkNotifications` も挙げているが、これは画像と別の話なので別のカードで直す（「範囲に含めないこと」を参照）。

## 目的

- 画像系の関数を使えない環境では、利用者が画像を添えられないようにし、本文だけの報告が確実に送れるようにする。
- Storage を整備したときに、Web クライアントのコードを変えずに画像添付を再開できるようにする。
- 文書を現在の実装に合わせ、再開の手順を残す。

## 決めたこと

1. **公開フラグ `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` を足す。** 値がちょうど `"true"` のときだけ画像添付を有効にする。未設定・空・それ以外の値は無効（既定は無効）。既存の `NEXT_PUBLIC_ENABLE_LOCAL_AUTH === "true"` と同じ判定の形にする。
2. **判定は関数 `isBugReportImagesEnabled()` にする**（`src/features/bug-report/constants.ts`）。呼ぶたびに `process.env` を読むので、テストで環境変数を切り替えられる。Next.js のビルドでは `process.env.NEXT_PUBLIC_*` の参照がそのまま値に置き換わるので、関数の中で読んでもクライアントで使える。
3. **無効のときのフォーム**: `BugReportForm` は `BugReportImagePicker` を描画しない。プライバシーの注意書きは、文言を分割せず、全文を 2 つ持って切り替える。
   - 有効のとき: 今の `privacyNote` をそのまま使う（文字どおり同じ）。
   - 無効のとき: 新しいキー `privacyNoteWithoutImages` を使う。全文は次のとおり（今の文から、添付画像に関する語と文だけを除いたもの。端末情報の自動添付・かんばんへの掲載・外部 AI への送信・個人情報を書かない注意は残す）。

     > 報告にはアプリのバージョンや端末情報（ブラウザ種別・言語など）が自動的に含まれます。送信内容はスクラムかんばんに掲載され、プロジェクトの閲覧権限を持つメンバーが確認できます。報告内容は起票のため、外部の AI サービス（Anthropic の Claude）に送信・整形されることがあります。氏名・パスワード・API キーなどの個人情報や機密情報は記入しないでください。
4. **無効のときの送信**: `useBugReportForm` は送る画像を変えない（選択済みの画像をそのまま送信処理へ渡す）。フォームが選択欄を出さないので、ふつうは画像が無い。万一画像があった場合は、黙って捨てて本文だけ送るのではなく、決めたこと 5 の例外を汎用の送信エラーとして表示し、入力と画像を残す（L-001・L-002）
5. **API の守り**: `submitBugReport` は、無効なのに画像が 1 枚以上渡されたら、関数の先頭（`getOrCreateUser()` より前）で `new Error("bug report images are disabled")` を投げ、ユーザーの取得・画像の変換・callable・Firestore への書き込みをどれも行わない。画像を黙って捨てて本文だけ送ることはしない（呼び出し元が気づけるようにする）。フックは画像をそのまま渡すが、無効のときはフォームが画像の選択欄を出さないので、ふつうは画像が無く、この例外は起きない。起きた場合、フォームは今の catch（`code` が `functions/resource-exhausted` 以外）により汎用の送信エラー（`status.submitError`）を表示する。
6. **フックとフォームの受け渡し**: `useBugReportForm` は `imagesEnabled`（真偽値）を返す。テスト用の差し替えとして、引数の `imagesEnabled` で既定値（`isBugReportImagesEnabled()`）を上書きできる。`BugReportPage` はそれを `BugReportForm` の必須の prop `imagesEnabled` に渡す。
   - JSDoc も直す: `BugReportForm`（画像選択は有効なときだけ `BugReportImagePicker` に委譲）、`useBugReportForm`（`imagesEnabled` は画像選択を出すかを伝えるだけで、送る画像は変えない。無効なのに画像があれば、黙って捨てずに `submitBugReport` の例外をエラーとして表示する）、`submitBugReport`（無効で画像ありなら例外を投げる）。
7. **Cloud Functions の動きは変えない。** `index.ts` は今のまま（画像系の 3 関数をエクスポートしない）。コメントだけ、「戻すときは `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` と合わせる。手順は docs/02-development/bug-report-secrets-config.md の「切り替え」」に直す。再開するときは、バケットの整備と、`index.ts` での 3 関数のエクスポートの復活と、このフラグの `true` を合わせて行う。その手順を文書に書く。
8. **文書を直す。** 次の文書を「画像系の 3 関数はいまエクスポートしていない。画像添付はフラグが有効なときだけ」の内容に合わせる。
   - `README.md`・`.env.local.example`・`.github/copilot-instructions.md`（「環境変数」の例）: 環境変数の例に `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED`（既定は空＝無効）を足す。
   - `docs/01-getting-started/SETUP_CHECKLIST.md`: 関数の一覧の画像系の 3 関数を「今はエクスポートしない（再開の手順は切り替え節）」に直し、環境変数の表に新しいフラグの行を足す。
   - `firebase-functions/README.md`: 概要の文と関数の表の画像系の 3 行、「3. 画像付き報告」の節を同じ内容に直す。
   - `docs/02-development/architecture.md`: 構成図の「画像受付・回収（Storage 有効時）」を「画像受付・回収（今は未エクスポート）」に直す。
   - `docs/03-testing/test-matrix.md`: 23-8 の備考に「`NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` かつ画像系関数の再開後のみ。手順は bug-report-secrets-config.md の切り替え」を足し、23-9〜23-13 の備考には「前提は 23-8 と同じ」を足す。さらに「フラグ無効では画像の入力欄が出ず、本文だけ送れる」行を 23-14 として足す。
   - `docs/04-reference/features.md`: 不具合報告の節の画像付き報告の記述と、入力項目の「スクリーンショット画像」を直す。
   - `docs/02-development/bug-report-feature-plan.md`: 画像添付を「実装済み」と書いた行に、現状（未エクスポート・フラグで無効）への 1 文を足す（過去の計画の本文は書き換えない）。
   - `docs/02-development/bug-report-secrets-config.md`: 既存の「### 切り替え」節を、再開の手順の正本として直す。手順 1（バケット・IAM・Eventarc・署名の権限）はそのまま。手順 2 の前に「`firebase-functions/src/index.ts` で 3 関数のエクスポートを戻す」を足して番号を振り直し、Web の公開（振り直した後の手順 4）で、ビルド環境の `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` でビルドし直して公開する（`NEXT_PUBLIC_*` はビルド時に埋め込まれる）。手順 4（ルールの公開）はそのまま。節の冒頭に「今は画像系の関数をエクスポートしておらず、画像添付はフラグで無効」と書く。ほかの文書からは、この節（`bug-report-secrets-config.md#切り替え`）を参照する。

## 範囲に含めないこと

- Storage バケットの作成や、画像系の関数のデプロイ（インフラの作業）。
- 画像系の関数そのもののテストの追加（カード #34・#43 で扱う）。
- `checkNotifications` を今もエクスポートしているように書いた文書（`SETUP_CHECKLIST.md`・`firebase-functions/README.md`・`docs/04-reference/features.md` の通知の節・`architecture.md`）の修正。別のカードにする（起票は利用者が行う）。
- 送信失敗時のエラーの文言の細分化。

## テスト

- `isBugReportImagesEnabled`: `"true"` で真、未設定・`""`・`"false"`・`"TRUE"`・`"1"`・`" true"` で偽。
- `BugReportForm`: `imagesEnabled` が偽なら画像の入力欄（`imagesLabel` のラベル）が無く、注意書きが `privacyNoteWithoutImages` になる。真なら入力欄があり、注意書きが `privacyNote` になる。既存のテスト（入力欄を前提にするもの）は、既定の props を `imagesEnabled: true` にして今の表示を確かめる。
- `useBugReportForm`: `imagesEnabled: false` で画像を追加してから送信すると、`submit` には画像がそのまま渡り、`submit` が例外を投げたら汎用の送信エラーを表示し、画像を残す。`imagesEnabled: true` では今までどおり画像が渡る。返す `imagesEnabled` が引数どおり。
- `submitBugReport`: フラグが無効で画像ありなら、`"bug report images are disabled"` の例外になり、`getOrCreateUser`・`httpsCallable` を呼ばず、Firestore にも書かない。フラグが無効で画像なしなら、今までどおり Firestore に書く。フラグが有効で画像ありなら、今までどおり callable を呼ぶ。
- `BugReportPage`: 既定（フラグ未設定）で画像の入力欄が無い。既存の画像付きの結合テストは、`beforeEach` で `process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED = "true"` にし、`afterEach` で元の値に戻して行う（元の値を保存して戻す。未設定だったなら delete する）。`api.test.ts` も同じ形でフラグを切り替える。
- 検証: `npm run verify:fast`。

## 確かめたこと

- `firebase-functions/src/index.ts` は画像系の 3 関数をエクスポートしていない（e0b0b5d4 以降）。
- `src/features/bug-report/api.ts:27-42` は画像があると `submitBugReportWithImages` を呼ぶ。
- 本番で実際に失敗するかは、本番へアクセスして確かめてはいない（コードからの判断）。
