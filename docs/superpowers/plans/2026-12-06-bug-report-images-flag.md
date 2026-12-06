# 不具合報告の画像添付を公開フラグで切り替える 実装プラン

> 実装者向け: タスクごとにテストを先に書き、失敗を確かめてから実装する。コミットはしない（開発フローの後の手順でまとめて行う）。

**Goal:** `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` が `"true"` のときだけ不具合報告の画像添付を使えるようにし、既定（無効）では画像の入力欄を出さず、デプロイしていない `submitBugReportWithImages` を呼ばないようにする。文書を現状に合わせる。

**設計書:** `docs/superpowers/specs/2026-12-06-bug-report-images-flag-design.md`

**気をつける知見:** L-001・L-002（無効で画像が渡ったら黙って捨てず例外にする）、L-203（同じ事実を書いた文書・コメント・確認表をまとめて直す）、L-462（公開フラグは `"true"` 完全一致・既定は無効）。

**検証コマンド:** `npm run verify:fast`（tailwind の検査・lint・型チェック・テスト）。途中は `npx cross-env TZ=Asia/Tokyo jest src/features/bug-report` で絞る。

---

### Task 1: フラグの判定関数 `isBugReportImagesEnabled`

**Files:**

- Modify: `src/features/bug-report/constants.ts`
- Create: `src/features/bug-report/__tests__/constants.test.ts`

- [ ] テストを書く:

```ts
import { isBugReportImagesEnabled } from "../constants";

describe("isBugReportImagesEnabled", () => {
  const original = process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED;
    } else {
      process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED = original;
    }
  });

  it('"true" のときだけ有効', () => {
    process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED = "true";
    expect(isBugReportImagesEnabled()).toBe(true);
  });

  it("未設定なら無効", () => {
    delete process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED;
    expect(isBugReportImagesEnabled()).toBe(false);
  });

  it.each(["", "false", "TRUE", "1", " true"])('"%s" なら無効', (value) => {
    process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED = value;
    expect(isBugReportImagesEnabled()).toBe(false);
  });
});
```

- [ ] 失敗を確かめる（関数が無い）。
- [ ] 実装（`constants.ts` の末尾）:

```ts
/**
 * 不具合報告の画像添付を使えるか。
 * 画像系の Cloud Functions（submitBugReportWithImages など）は Storage を整備するまでエクスポートしていないため、
 * 既定は無効。NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED が "true" のときだけ有効にする。
 * 再開の手順は docs/02-development/bug-report-secrets-config.md の「切り替え」。
 * 呼ぶたびに読む（テストで切り替えられるように。ビルドでは値に置き換わる）。
 */
export const isBugReportImagesEnabled = (): boolean =>
  process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED === "true";
```

- [ ] テストが通る。

### Task 2: API の守り（`submitBugReport`）

**Files:**

- Modify: `src/features/bug-report/api.ts`
- Modify: `src/features/bug-report/__tests__/api.test.ts`

- [ ] テスト: ファイルの一番外側で `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` の元の値を保存し、外側の `afterEach` で戻す（Task 1 と同じ形）。下の 2 つの `describe` は、どちらも既存の `describe("submitBugReport")` の内側に入れ子にする（外側の `beforeEach` のモックの設定と `jest.clearAllMocks()` を使うため）。既存の画像付きのテストは、`describe` 内の `beforeEach` で `process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED = "true"`、`afterEach` で元に戻す（Task 1 と同じ戻し方）。画像付きのテストを `describe("画像添付が有効なとき")` にまとめる。新しいテストを足す:

```ts
describe("画像添付が無効なとき", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED;
  });

  it("画像があれば、ユーザーの取得・callable・Firestore への書き込みをせずに例外を投げる", async () => {
    const image = new File([new Uint8Array(8)], "a.png", { type: "image/png" });
    await expect(
      submitBugReport({ description: "内容", stepsToReproduce: "" }, [image]),
    ).rejects.toThrow("bug report images are disabled");
    expect(firebaseLib.getOrCreateUser).not.toHaveBeenCalled();
    expect(functions.httpsCallable).not.toHaveBeenCalled();
    expect(firestore.setDoc).not.toHaveBeenCalled();
  });

  it("画像が空の配列なら、今までどおり Firestore に保存する", async () => {
    await submitBugReport({ description: "内容", stepsToReproduce: "" }, []);
    expect(firestore.setDoc).toHaveBeenCalledTimes(1);
    expect(functions.httpsCallable).not.toHaveBeenCalled();
  });
});
```

（入力の型は既存テストの呼び方に合わせる。`title` を渡している既存テストがあればそれに倣う。）

- [ ] 失敗を確かめる。
- [ ] 実装（`submitBugReport` の先頭、`getOrCreateUser()` より前）:

```ts
if (images?.length && !isBugReportImagesEnabled()) {
  throw new Error("bug report images are disabled");
}
```

JSDoc に「画像添付が無効（`isBugReportImagesEnabled()` が偽）なのに画像が渡されたら、何も送らずに例外を投げる」を足す。

- [ ] テストが通る。

### Task 3: フック（`useBugReportForm`）

**Files:**

- Modify: `src/features/bug-report/hooks/useBugReportForm.ts`
- Modify: `src/features/bug-report/__tests__/useBugReportForm.test.tsx`

- [ ] テスト（ファイルの一番外側で `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` の元の値を保存し、`afterEach` で戻す。既存の画像を渡すテストは `useBugReportForm({ submit, imagesEnabled: true })` に変える）:

```ts
it("imagesEnabled が偽なら、画像を追加していても submit には空の配列を渡す", async () => {
  const submit = jest.fn().mockResolvedValue("id");
  const { result } = renderHook(() =>
    useBugReportForm({ submit, imagesEnabled: false }),
  );
  act(() => {
    result.current.imageAttachments.addImages([createFile("1.png")]);
    result.current.setDescription("内容");
  });
  await act(async () => {
    await result.current.handleSubmit();
  });
  expect(submit).toHaveBeenCalledWith(
    { description: "内容", stepsToReproduce: "" },
    [],
  );
  expect(result.current.status).toBe("success");
});

it.each([true, false])("imagesEnabled=%s をそのまま返す", (value) => {
  const { result } = renderHook(() =>
    useBugReportForm({ imagesEnabled: value }),
  );
  expect(result.current.imagesEnabled).toBe(value);
});

it("imagesEnabled を省くと isBugReportImagesEnabled() に従う（未設定なら偽）", () => {
  delete process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED;
  const { result } = renderHook(() => useBugReportForm());
  expect(result.current.imagesEnabled).toBe(false);
});
```

（`setDescription` と `addImages` を同じ `act` で呼ぶとき、既存テストが別々の `act` にしていればそれに倣う。）

- [ ] 失敗を確かめる。
- [ ] 実装: 引数の型に `imagesEnabled?: boolean`（JSDoc「画像添付を使えるか（テスト差し替え用。既定は `isBugReportImagesEnabled()`）」）を足し、`imagesEnabled = isBugReportImagesEnabled()` を既定値にする。`submit` の第 2 引数を `imagesEnabled ? imageAttachments.images : []` にする。戻り値に `imagesEnabled` を足す。JSDoc に「画像添付が無効なら画像を送らない」を足す。
- [ ] テストが通る。

### Task 4: フォームとページ（`BugReportForm`・`BugReportPage`）と文言

**Files:**

- Modify: `src/features/bug-report/locales/ja.json`（`form.privacyNoteWithoutImages` を足す）
- Modify: `src/features/bug-report/components/BugReportForm.tsx`
- Modify: `src/features/bug-report/components/BugReportPage.tsx`
- Modify: `src/features/bug-report/__tests__/BugReportForm.test.tsx`
- Modify: `src/features/bug-report/__tests__/BugReportPage.test.tsx`

- [ ] 文言（`form` の `privacyNote` の次）:

```json
"privacyNoteWithoutImages": "報告にはアプリのバージョンや端末情報（ブラウザ種別・言語など）が自動的に含まれます。送信内容はスクラムかんばんに掲載され、プロジェクトの閲覧権限を持つメンバーが確認できます。報告内容は起票のため、外部の AI サービス（Anthropic の Claude）に送信・整形されることがあります。氏名・パスワード・API キーなどの個人情報や機密情報は記入しないでください。",
```

- [ ] `BugReportForm.test.tsx`: `defaultProps` に `imagesEnabled: true` を足す（既存のテストは今の表示を確かめる）。既存の「privacyNote を表示する」テストは、題を「画像添付が有効なとき privacyNote を表示する」に直し、下の「`imagesEnabled: true`」のテストと重ねない（新しいテストは無効のときだけ足す）。新しいテスト:
  - `imagesEnabled: false` → `queryByLabelText(texts.form.imagesLabel)` が無い。`getByText(texts.form.privacyNoteWithoutImages)` がある。`queryByText(texts.form.privacyNote)` が無い。
- [ ] `BugReportPage.test.tsx`: 画像を使うテストを `describe("画像添付が有効なとき")` にまとめ、`beforeEach` でフラグを `"true"`、`afterEach` で元に戻す。ファイルの一番外側でもフラグの元の値を保存し、`afterEach` で戻す。新しいテスト: テストの中で `delete process.env.NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` してから描画 → 画像の入力欄が無く、本文だけで送信すると `submitBugReport` の第 2 引数が `[]`。
- [ ] 失敗を確かめる。
- [ ] 実装:
  - `BugReportForm` の Props に必須の `imagesEnabled: boolean` を足す。`imagesEnabled` が真のときだけ `BugReportImagePicker` を描画する。注意書きは `imagesEnabled ? texts.form.privacyNote : texts.form.privacyNoteWithoutImages`。JSDoc を「画像選択は、画像添付が有効なときだけ BugReportImagePicker に委譲する」に直す。
  - `BugReportPage` は `imagesEnabled={form.imagesEnabled}` を渡す。
- [ ] `npx cross-env TZ=Asia/Tokyo jest src/features/bug-report` が通る。

### Task 5: コメントと文書

**Files:**

- Modify: `firebase-functions/src/index.ts`（コメントのみ）
- Modify: `README.md`、`.env.local.example`、`.github/copilot-instructions.md`
- Modify: `docs/01-getting-started/SETUP_CHECKLIST.md`
- Modify: `firebase-functions/README.md`
- Modify: `docs/04-reference/features.md`
- Modify: `docs/02-development/bug-report-secrets-config.md`
- Modify: `docs/02-development/architecture.md`
- Modify: `docs/03-testing/test-matrix.md`

- [ ] `index.ts` のコメント:
      `// 画像系関数（submitBugReportWithImages・cleanupExpiredBugReportImages・cleanupLateBugReportImage）は Storage バケット未整備のため未エクスポート（デプロイ時のリージョン解決失敗を避ける）。`
      `// 戻すときは Web の NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true と合わせる。手順は docs/02-development/bug-report-secrets-config.md の「切り替え」。`
- [ ] `README.md`（env の例の `NEXT_PUBLIC_FUNCTIONS_URL=` の後）・`.env.local.example`・`.github/copilot-instructions.md` の env の例に、`# 不具合報告の画像添付（画像系の Cloud Functions を再開したときだけ true）` と `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=` を足す（各ファイルの既存の書き方に合わせる）。
- [ ] `SETUP_CHECKLIST.md`: 関数の一覧の前文の「既定の Storage バケットがあるときは…デプロイできます。」を「画像付き報告用の 3 関数は、Storage バケットを整備するまでエクスポートしていません（再開の手順は [bug-report-secrets-config.md の切り替え](../02-development/bug-report-secrets-config.md#切り替え)）。」に、3 行の括弧書きを「今はエクスポートしていない」に直す。環境変数の表に `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` の行（任意・`true` のときだけ画像添付を表示・既定は空）を足す。
- [ ] `firebase-functions/README.md`: 概要の文の画像の部分、表の 3 行のトリガー欄、「3. 画像付き報告」の節の「既定の Storage バケットがあるときだけエクスポートします。」、ディレクトリ構成のコメント（65 行目付近の「Storage 有効時の 3 関数」）を、今はエクスポートしていないこと・再開の手順への参照に直す。
- [ ] `features.md:638` 付近: 「（既定の Storage バケットがあるときだけエクスポート）」を「（今はエクスポートしていない。Web の画像添付は `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` のときだけ表示。再開は [切り替え](../02-development/bug-report-secrets-config.md#切り替え)）」に直す。同じ節の画像付き報告の箇条（626-627 行付近）の先頭に「画像添付を有効にした環境では」を足す。入力項目の「スクリーンショット画像（任意、…）」（616 行付近）の括弧書きに「画像添付を有効にした環境のみ（`NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true`）」を足す。
- [ ] `docs/02-development/bug-report-feature-plan.md:207` 付近（画像添付を「実装済み」と書いた行）の末尾に「現在は画像系の関数を未エクスポートで、Web はフラグで無効（[切り替え](bug-report-secrets-config.md#切り替え)）」を足す（過去の計画の本文は書き換えない）。
- [ ] `bug-report-secrets-config.md`: 「## 添付画像の受付と回収」の冒頭に「今は画像系の関数をエクスポートしておらず、Web の画像添付は `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` で無効にしています。再開するときは下の「切り替え」に従います。」を足す。「### 切り替え」の冒頭にも「今は画像系の関数をエクスポートしておらず、画像添付はフラグで無効です。この節が再開の手順です。」を置く。手順 2 の前に「`firebase-functions/src/index.ts` で画像系の 3 関数のエクスポートを戻す」を足し（番号を振り直す）、Web を公開する手順（振り直した後の手順 4）を「ビルド環境で `NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` にしてビルドし直し、新しい Web クライアントを公開し…」にする（`NEXT_PUBLIC_*` はビルド時に埋め込まれるため、公開済みのビルドの環境変数を変えるだけでは効かない）。
- [ ] `architecture.md:26`: 「画像受付・回収（Storage 有効時）」を「画像受付・回収（今は未エクスポート）」に直す。
- [ ] `test-matrix.md`: 23-7〜23-13 のうち画像に関わる行の備考の末尾に「（`NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED=true` かつ画像系関数の再開後のみ。手順は bug-report-secrets-config.md の切り替え）」を足す。23-14 として「画像添付が無効のとき、画像の入力欄が出ず、本文だけ送れる」行を足す（列は既存の行と同じ）。
- [ ] 直し漏れの確認: `grep -rn "Storage バケットがあるとき\|Storage 有効時\|バケットがあるときだけ" --include="*.md" . | grep -v node_modules | grep -v docs/superpowers` が 0 件（過去の設計書・プランは記録として残す）。`grep -rn NEXT_PUBLIC_BUG_REPORT_IMAGES_ENABLED` で上の各ファイルに出ること。
- [ ] `npx prettier --check` で変更した Markdown・JSON の整形を確かめ、崩れていれば `npx prettier --write <ファイル>` で直す。

### Task 6: 全体の検証

- [ ] `npm run verify:fast` が通る。
- [ ] 設計書の「テスト」の節と、足したテストが合っていることを確かめる（違いがあれば設計書を直す）。

---

## 実装の後に変わった点

- テストのフラグの設定と戻し方は、共有のヘルパー `src/features/bug-report/__tests__/imagesEnabledEnv.testUtils.ts`（`setImagesEnabledEnv`・`restoreImagesEnabledEnv`）にまとめ、4 つのテストファイルから呼ぶ（refactor-srp 第 1 周）。
- `useBugReportForm.test.tsx` は、画像を追加する既存のテスト 3 件（送信しないバリデーションエラーと、送信失敗の `it.each` を含む）すべてに `imagesEnabled: true` を付けた。
- `BugReportForm` の Props の `imagesEnabled` にも JSDoc を付けた。
- `.env.local.example` のコメントは、そのファイルの既存のコメントに合わせて英語にした。
- `test-matrix.md` の条件の注記は 23-8〜23-13 にだけ付けた。23-7（送信中・完了・エラーの表示）は画像に限らない行なので付けていない。
- `firebase-functions/README.md` の `submitBugReportWithImages` の行は、トリガー欄を「クライアントから呼び出し（今は未エクスポート）」にした。
- prettier の `--write` で、`README.md`（空行 1 つ）と `test-matrix.md`（別の表の列幅）に、今回の範囲外の空白だけの変更が入った（main の時点で整形が崩れていた）。
- 検証: `npm run verify:fast` が通った（テスト 1358 スイート・7259 件）。
- ローカルレビュー第 1 周で、フックが無効時に画像を空の配列へ差し替える処理（Task 3）をやめた。画像を黙って捨てることになり、設計書の決めたこと 5 と矛盾するため。フックは画像をそのまま渡し、無効時に画像があれば `submitBugReport` の例外を汎用の送信エラーとして表示する。Task 3 のテスト「imagesEnabled が偽なら…空の配列を渡す」は「imagesEnabled が偽でも、選択済みの画像を黙って捨てずに submit へ渡し、submit の失敗をエラーとして表示する」に置き換えた。
- ローカルレビュー第 2 周で、`test-matrix.md` の条件の注記を 23-8 にだけ全文で書き、23-9〜23-13 は「前提は 23-8 と同じ」にした。
