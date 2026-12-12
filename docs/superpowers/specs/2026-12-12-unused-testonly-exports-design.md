# 設計: 未使用・テストだけが使う export を整理する

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/75?project=8

## 目的

`src` の named export のうち、他のファイルから参照されないもの（UNUSED）と、テストや Story からしか参照されないもの（TESTONLY）を減らす。型の export が残ると、変更時に使われていると誤解されやすい。テストだけが内部の関数を呼ぶと、本番の入口の挙動が変わってもテストが通る。

## 現状

計測は `node /Users/mash/Desktop/dev-flow-kit/scripts/node/find-unused-exports.mjs --base 28c979b0e59b3ffb307e2d7dcd895dab8dcf90f3 --src src`。最初のコミットを基準にするのは、`origin/main` との差分だと未変更ファイルが対象に入らないため。スクリプトは `src` の `.ts` / `.tsx` だけを見て、名前の単語一致で参照を数える。`__tests__`、`.test.`、`.spec.`、`.stories.` をテスト側とみなす。`__fixtures__` はテスト側に入らない。

2026-12-12 の `main`（`849c6f48`）では UNUSED 82 件、TESTONLY 103 件。カード記載の 69 / 67 より増えている。対象はカードの例示ファイルに限らず、この計測に出た名前すべて。

スクリプトの対象外だが本番が使う参照がある。

- `next.config.ts` が `SECURITY_HEADERS`、`HOME_ENTRY_NAMES`、`collectEntryInitialFiles`、`isHomeShellAsset` を import する。`src` 内ではテストだけが名前を書くので、スクリプトは TESTONLY または UNUSED と出す。
- Next.js は `src/app/layout.tsx` の `viewport` を規約で読む。`src` の他ファイルは名前を書かない。

## 決めたこと

推奨案を採用する。ユーザー確認はしない（feature-queue の方針）。

### 対象と判定

- 実装の直前に、上と同じコマンドを再実行し、出た名前を作業一覧にする。設計時の件数は目安で、再実行の結果を正とする。
- 完了判定も同じコマンド（`--base` は最初のコミット、`--src src`）。`origin/main` 基準だけでは、触っていないファイルの残件が見えない。
- スクリプトの見逃し（同名の別物）があっても、出た名前は実参照を確認してから export を外す。

### UNUSED

他の `src` ファイルが名前を書いていない export。

- 型（`export type` / `export interface`）は export を外す。同じファイルの中で使う型は、export なしの宣言として残す。
- 関数・定数で、同じファイルの本番コードが名前を使っているものは export を外す。
- 同じファイルでも名前が宣言以外に出てこない関数・定数は削除する。
- `HOME_ENTRY_NAMES` は `next.config.ts` が使うので export を残す。スクリプト上は UNUSED のまま残る。これを UNUSED 0 件の例外とする。

カードの未確認点「型の一部は規約上の公開で使う意図がありうる」への判断: `src` のどのファイルも名前を書いていない型は、公開の利用者がいない。再 export や互換のための型 export は残さない（L-311）。

### TESTONLY

テストまたは Story だけが名前を書いている export。本番の呼び出しを新しく足して TESTONLY を消すことはしない。テストを、今の本番の入口に合わせる。

次の手順で処理する。

1. 同じファイルの本番が呼んでいる関数・定数は export を外す。テストは、そのモジュールの本番の公開関数（例: `parseStorageValue`、`useCurrentMinute`、`notifyCurrentMinute`、`registerAppServiceWorkers`、ハンドラ）を呼ぶ。内部関数の分岐が入口の既存テストに無ければ、入口経由のテストを足す。内部関数を直接呼ぶテストは、入口のテストに置き換えたら消す。
2. 仕様の定数をテストが値ごと固定している場合、本番の公開の値が同じ内容を返すならその公開の値で固定する。返さないなら、テストは期待するリテラルを書く。定数の export は外す。リテラルと実装がずれたらテストが落ちる。
3. 型の export は外す。テストは公開関数の引数・戻り値の推論か、そのテストファイル内の型を使う。
4. 本番が一度も呼ばない関数で、テストだけが呼ぶものは、次のどちらかにする。入口が同じ振る舞いを既に持つなら、テストをその入口へ移す。入口がその振る舞いを持たないなら、その関数と、その関数だけを確かめるテストを削除する。入口のテストが、消す関数を比較のためだけに使っている場合は、関数を呼ばずに同じ比較ができる値をテスト内で作る。例: `toDateKey` は計測上 TESTONLY で、定義ファイルの本番コードは呼んでいない。書式を固定するテストは消す。`jstTodayBoundary.test.ts` のローカル暦日と JST の今日の比較は、`toDateKey` を import せず、テスト内で年月日を組み立てる。

`matchesDefaultShape` と `getCurrentMinute` はカードの例。どちらも同じファイルの公開入口が使う。export を外し、テストは `parseStorageValue` と `useCurrentMinute` / `notifyCurrentMinute` で同じ性質を固定する。同じ分のあいだ値が変わらないこと、通知が無いと表示が変わらないことは、フックの戻り値で見る。

`registerServiceWorkers` とパス定数は、本番の入口が `registerAppServiceWorkers` と `getFcmServiceWorkerRegistration` 側である。テストは公開の登録関数を呼び、パスはリテラルで確かめる。内部の `registerServiceWorkers` は export しない。

### 残してよい TESTONLY / UNUSED

完了時にスクリプトへ残ってよいのは、次の名前だけ。これ以外が残ったら未完了。

本番が `src` の外から使う（スクリプトが見ない）:

- `HOME_ENTRY_NAMES`（UNUSED）
- `SECURITY_HEADERS`
- `collectEntryInitialFiles`
- `isHomeShellAsset`

フレームワークが規約で読む:

- `viewport`

`__fixtures__` の、テスト用データ（スクリプトがテストファイルとみなさない）:

- `sampleMonthlyHistory`
- `sampleCalendarPomodoroHistory`
- `samplePomodoroHistory`
- `createBaseViewModel`
- `sampleTrainDelay`
- `sampleCompletedRoutines`
- `sampleTodoLists`
- `sampleWorkSessions`
- `sampleSessionHistory`
- `STATICS_BEFORE_LISTS`
- `STATICS_AFTER_LISTS`

テスト専用のリセット（名前が `ForTests` で、本番は呼ばない）:

- `resetUserDocWatchForTests`
- `resetWatchRemoteForTests`

テストと Story だけが描画する部品（`SettingsPage` は import していない。部品の削除や画面への配線はこのカードの範囲外）:

- `CloudSyncSection`
- `SectionCard`

`ChunkLike` と `ChunkGroupLike` は `next.config.ts` が名前を書いていない。型の export は外す。`collectEntryInitialFiles` の引数型としては、export なしで残す。

### やらないこと

- 実行時の挙動、保存形式、画面の配線の変更
- 本番の画面が使っていない部品の削除
- `find-unused-exports.mjs` の改修（`src` 外の参照や `__fixtures__` の扱い）
- `firebase-functions` 配下
- ドキュメント中の旧い名前の一括更新（コードの import とテストを直したあと、型チェックが落ちる参照だけ直す）

## 受け入れ条件

1. 最初のコミットを `--base` にした `find-unused-exports.mjs --src src` の出力が、上の「残してよい」名前だけである。UNUSED で残るのは `HOME_ENTRY_NAMES` だけ。
2. export を外した型・関数・定数を、テストと Story が import していない。
3. 本番の入口が持つ性質は、入口のテストで固定されている。入口のテストは、export を外した内部関数を import していない。本番が呼ばない関数を消した場合、その関数だけを見ていたテストは残っていない。入口のテストが比較のためだけにその関数を使っていた場合は、関数を import せずに同じ比較をしている。
4. `next.config.ts` の `SECURITY_HEADERS` と事前キャッシュの関数・`HOME_ENTRY_NAMES` の import は残る。
5. lint、typecheck、typecheck:functions、`npm test -- --runInBand` が通る。

## 知見

- L-311: 未使用の export とテストだけの export を残さない。テストだけが使う export は、単体で固定する純粋な規則に限り、その判断を残す。このカードでは、純粋な規則も本番の入口から確かめられるものは入口へ寄せる。残すのは、スクリプトの対象外の本番参照、規約の export、fixtures、テスト用リセット、画面が使っていない部品の描画用 export に限る。
- L-060: 内部関数を直接呼ぶテストは、本番の入口がその関数を使わなくなっても通る。テストの import を本番の入口へ移す。
- 優先度 A のチェックリストは確認した。保存・認証・同期の契約は変えない。データ消失や認証漏れに当たる項目は、この変更の範囲では該当しない。

## 検討した案

1. **推奨:** export を外し、テストを本番の入口へ移す。スクリプトの盲点だけ残す。
2. TESTONLY の関数を本番から呼ぶよう配線を足す。完了件数は減るが、今使っていない関数を本番へ入れることになり、挙動の範囲が広がる。採用しない。
3. 純粋な規則は TESTONLY のまま残す。カードの「テストを本体の入口に合わせる」と、`matchesDefaultShape` / `getCurrentMinute` の例に合わない。採用しない。
