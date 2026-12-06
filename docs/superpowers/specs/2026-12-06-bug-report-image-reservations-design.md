# 不具合報告の画像の予約の境界のテスト（設計）

- 対象カード: スクラムかんばん #43「不具合報告の画像の予約の境界（期限切れの確定・既存の報告・不正なパス・利用量の異常）のテストを追加する」
- 日付: 2026-12-06

## 背景

`firebase-functions/src/bugReport/imageIntake/` の予約・確定・回収には、利用量の帳尻を合わせる、意図しない削除を防ぐ、報告を上書きしない、という守りがある。この守りのうち、次の行と分岐はどのテストからも実行されていない（`imageIntake.test.ts` と `imageReportFunctions.test.ts` を流した実測）。

- `imageReservations.ts`
  - 51〜53 行目: 利用量のレコードが壊れていたら例外にする。
  - 66〜68 行目: 解放で利用量が負になるなら例外にする。`|| a.bytes < b.bytes`（`count` は足りて `bytes` だけ足りない場合）は、カバレッジでは分岐として数えられない（v8 は `||` の右辺を分岐にしない）ので、変異で確かめる。
  - 95 行目: 同じ報告の ID の予約が既にあれば例外にする（例外になる分岐）。
  - 126 行目: 確定のとき、予約が無い（`value?.` が `undefined`）分岐。
  - 173〜175 行目: 回収の取得で、`expiresAt` か `cleanupAt` が不正なら例外にする。
  - 190 行目: 解放で、予約が無い・`deleting` でないなら何もしない分岐。
- `imageCleanup.ts` 29〜31 行目: 予約の画像のパスが `{prefix}/{uid}/{reportId}/` の外か、ファイル名の形が違えば、削除せずに例外にする。

確定の 125〜130 行目のうち、`pending` の予約をちょうど期限の時刻に確定するケースと、報告が既にあるケースも、テストで確かめていない（既存のテストが期限の時刻で確定を拒むのは、予約が `deleting` になった後だけ）。

## 決めたこと

1. **テストだけを足す。** 本番のコードは変えない。追加先はカードの指定どおり `firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts`。
2. **偽の Firestore（`agentApi/__tests__/fakeFirestore.ts`）に、壊れた状態を初期値として入れて確かめる。** 予約や利用量のレコードを、本番の処理を通さずに `createFakeFirestore({ [path]: data })` で用意する。パスは `imageReservationRef(db, "report").path` と `imageUsageRefs(db, uid)` から取る（文字列を直書きしない）。報告のパス `bugReports/report` は、既存のテストに合わせて直書きする。
3. **拒まれたときは、例外に加えて「何も書かれていない」ことを、レコードの全体の一致で確かめる。** 予約・利用量（user と global）・報告のそれぞれについて、前と同じ値か、作られていないことを `toEqual` / `toBeUndefined` で見る。
   - 偽の Firestore は初期値に渡したオブジェクトをそのまま返すので、期待値は初期値と同じ変数にせず、呼ぶたびに新しいオブジェクトを返す関数（`reservation()` など）か `structuredClone` で用意する（本番がその場で書き換えても気づけるように）。
   - 偽の Firestore はトランザクションの中の書き込みを commit のときにまとめて反映し、例外のときは何も反映しないので、本番の Firestore と同じ「全部か無しか」を確かめられる。
4. **回収で例外になる場合は、例外の前に済んだ書き込みも確かめる。** `reclaimExpiredImages` は、予約を `deleting` にする取得（別のトランザクション）を済ませてから、パスを確かめ、削除し、解放する。そのため、パスが不正なときと解放で例外になるときは、予約が `deleting`・`cleanupAt` が 15 分後になっていることまで確かめる（次の回収で再び試すため）。解放で例外になるときは、本番は利用量の確認より前に画像の削除を済ませる。消すのは期限切れで消す予定の画像で、予約は `deleting` で残り、次の回収で見つからなくても通る削除がもう一度呼ばれるだけなので、失うものは無い。この順はそのまま確かめる（`remove` が 1 回呼ばれる）。
5. **テストの名前は、このファイルの既存のテストに合わせて英語で書く。** 同じディレクトリの `imageReportFunctions.test.ts` は日本語だが、1 つのファイルの中で言語を混ぜない。足すケースは `describe("image reservation boundaries")` にまとめる。
6. **別の UID のパスは、本来の UID と同じ長さにする（`user` に対して `evil`）。** 長さが違うと、`path.slice(prefix.length)` で切り出したファイル名の部分も形が崩れ、ファイル名の形の確認だけで例外になる。これでは、`startsWith(prefix)` の確認を消す誤りを見逃す（L-616）。ファイル名の形が違う場合は、別の行として足す。

## 代替と選ばなかった理由

- **解放と予約の取得を、すべて直接呼ぶ。** 実際の経路は `reclaimExpiredImages` なので、ケース 7・8・9 はそこを通し、`remove` が呼ばれるか・呼ばれないかも確かめる（期限が不正な予約も、`cleanupAt` が正しければスケジューラに拾われて回収に渡る）。直接呼ぶのはケース 10 の `releaseReservation` だけ。`pending` の予約は回収を通すと取得で `deleting` になるので、回収を通しては「`deleting` でない予約の解放」を作れない。
- **偽の Firestore に任意のタイミングで書き換える機能を足す。** 初期値で壊れた状態を作れば足りるので、共通の部品は変えない。

## 確かめるケース

`now = 1000`、`pendingEnd = now + 60 * 60 * 1000`（既存のテストの定数）。画像は既存の `png`（1 枚）。

初期値として入れる予約は、特に書かない限り `{ uid: "user", images: [{ path: "{prefix}/user/report/0.png", contentType: "image/png", size: png.length }], status: "pending", expiresAt: pendingEnd, cleanupAt: pendingEnd }`。利用量は、特に書かない限り user と global の両方が `{ count: 1, bytes: png.length }`（予約 1 枚分）。

### 確定（`submitReservedReport`）

1. `pending` の予約を、ちょうど `pendingEnd`（`expiresAt` と同じ時刻）に確定する → `failed-precondition`。`bugReports/report` は作られず、予約は前と同じ（`pending`、期限もそのまま）、利用量（user と global）も前と同じ。
2. `bugReports/report` が既にある状態で、期限の前（`pendingEnd - 1`）に確定する → `failed-precondition`。既存の報告は前と同じ、予約と利用量（user と global）も前と同じ。
   - **2-2.** 予約の `status` が `submitted`・`deleting`（期限・報告・期限の値の条件はすべて通る）の状態で、`pendingEnd - 1` に確定する → `failed-precondition`。`bugReports/report` は作られず、予約と利用量（user と global）は前と同じ。本番の流れでは届かない状態（報告の ID は呼ぶたびに作り、確定は 1 回だけ。`deleting` は期限切れの後にしか作られない）だが、`status` の条件だけが拒む状態として固定する。PR レビューで足した。
3. 予約が無い状態で確定する → `failed-precondition`。`bugReports/report`・予約・利用量（user と global）は作られない。
4. 予約の `expiresAt` が不正（`"x"`、`pendingEnd + 0.5`）な状態で、`pendingEnd - 1` に確定する → `failed-precondition`。どちらも確定の時刻より大きいので、期限の比較だけでは拒まれない（`pendingEnd + 0.5` は `Number.isSafeInteger` の確認だけが拒む）。`bugReports/report` は作られず、予約と利用量（user と global）は前と同じ。

### 予約（`reserveImages`）

5. 同じ報告の ID で 2 回予約する。2 回目は `now + 1` で呼ぶ（1 回目と同じ引数だと、上書きされても予約が同じ値になり、予約の確認が偶然に通る）→ `Image reservation already exists`。利用量（user と global）は 1 枚分のまま（二重に足さない）、予約は 1 回目のまま（`expiresAt` が `pendingEnd`）。
6. user の利用量のレコードが不正（`{ count: "1", bytes: 0 }`、`{ count: 0, bytes: "1" }`）→ `Invalid image usage record`。user のレコードは前と同じ、global のレコードと予約は作られない。

### 回収（`reclaimExpiredImages`）と解放

7. 予約の画像のパスが不正（別の UID `evil` の `{prefix}/evil/report/0.png`、ファイル名の形が違う `{prefix}/user/report/sub/0.png`）で、`pendingEnd` に回収する → `Invalid reserved image path`。`remove` は呼ばれず、利用量（user と global）は前と同じ。予約は `deleting`・`cleanupAt` が `pendingEnd + 15 分` になる（それ以外の値は前と同じ）。
8. 利用量が予約より少ない状態で、`pendingEnd` に回収する。2 行に分ける。(a) user が `{ count: 0, bytes: png.length }`、global が `{ count: 1, bytes: png.length }`（user の `count` で例外）。(b) user が `{ count: 1, bytes: png.length }`、global が `{ count: 1, bytes: png.length - 1 }`（user の差し引きは通り、global の `bytes` で例外）。どちらも → `Image quota counters are below the reserved usage`。`remove` は予約のパスで 1 回呼ばれ、利用量（user と global）は前と同じ。予約は 7 と同じく `deleting` で残る。
9. 予約の `expiresAt` が不正（`"x"`）か、`cleanupAt` が不正（`pendingEnd - 0.5`。文字列は回収の問い合わせ `cleanupAt <= now` に入らないので、問い合わせに入り整数の確認だけが拒む値にする）な状態で、`pendingEnd` に回収する → `Invalid image reservation expiration`。`remove` は呼ばれず、予約と利用量は前と同じ（L-796: 期限が不正なら消さない）。
10. 予約が無い、または `pending` の状態で `releaseReservation` を呼ぶ → 何も変わらない（予約・利用量は前と同じ、無ければ無いまま）。

## テスト

- 追加先: `firebase-functions/src/bugReport/imageIntake/__tests__/imageIntake.test.ts`。`releaseReservation` を import に足す。
- ケース 2-2・4・6・7・8・9・10 は、行の違いだけなので `it.each` にする。ケース 4 の `pendingEnd + 0.5` の行は、`isUsageValue` の `Number.isSafeInteger` の確認を消す誤りを捕まえる。
- 完了条件の確認: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/imageIntake --coverage --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/image{Reservations,Cleanup}.ts'` で、2 つのファイルの未実行の行が無く、背景に挙げた分岐がすべて実行されることを確かめる（`--coverageReporters=json` の `b` で 0 の分岐を数える）。51 行目の `data?.count`・`data?.bytes` の `?.` が短絡する 2 つの分岐は、`exists` が true なら `data()` が必ず値を返すので、本番でも偽の Firestore でも通らない。実行後に 0 が残るのはこの 2 つだけであることを確かめる。
- 変異の確認（手順はこの節の最後に書く）:
  - 確定の `value.expiresAt <= time` を `<` にする → ケース 1
  - 確定の `existingReport.exists` の条件を消す → ケース 2
  - 確定の `value?.status !== "pending"` を `value === undefined` にする → ケース 2-2 の 2 行（PR レビューで足した）
  - 確定の `value?.status !== "pending"` を `value !== undefined && value.status !== "pending"` にする → ケース 3（予約が無いと `value.expiresAt` で TypeError になり、`code` が `failed-precondition` でなくなる）
  - 確定の `!isUsageValue(value.expiresAt)` の条件を消す → ケース 4 の `"x"` と `pendingEnd + 0.5` の 2 行（確認を消すと、どちらも期限の比較では拒まれない。`Number.isSafeInteger` だけを捕まえるのは次の変異）
  - `isUsageValue` から `Number.isSafeInteger(value) &&` を消す → ケース 4 の `pendingEnd + 0.5` の行
  - 予約の 95 行目（既存の予約の確認）を消す → ケース 5
  - `readUsage` の値の確認（51〜53 行目）を消す → ケース 6
  - `readUsage` の確認から `|| !isUsageValue(data?.bytes)` を消す → ケース 6 の `bytes` の行
  - 回収のパスの確認から `!path.startsWith(prefix) ||` を消す → ケース 7 の `evil` の行
  - 回収のパスの確認からファイル名の形の確認を消す → ケース 7 の `sub/0.png` の行
  - `subtract` の確認（66〜68 行目）を消す → ケース 8 の (a)・(b)
  - `subtract` の確認から `|| a.bytes < b.bytes` を消す → ケース 8 の (b)
  - 回収の取得の `!isUsageValue(current.expiresAt)` の条件を消す → ケース 9 の `expiresAt` の行
  - 回収の取得の `!isUsageValue(current.cleanupAt)` の条件を消す → ケース 9 の `cleanupAt` の行
  - 解放の `current?.status !== "deleting"` を `!current` にする → ケース 10 の `pending` の行
  - 解放の `current?.status` を `current!.status` にする → ケース 10 の予約が無い行（TypeError）
- 全体の検証: `npm run verify`。

変異の確認の手順: 本番のファイルを scratch に控え、控えた直後にテストのファイル全体が通ることを確かめる。変異を 1 つずつ入れ、`cmp` で控えと違うことを確かめてから、ファイル全体と `-t` の単独実行で、狙ったケースが落ち、失敗のメッセージが狙いどおりであることを確かめる。終わるたびに控えから書き戻し、`cmp` で一致とファイル全体の PASS を確かめる。git checkout・stash は使わない。

## 影響範囲

テストだけ。本番の振る舞いは変わらない。Storage と Firestore は偽物なので、実際のルールやインデックスは確かめない。

範囲外（別のカードの候補）: 期限が不正な予約は、回収の取得が `cleanupAt` を進める前に例外になるので、回収の問い合わせ（`cleanupAt` の古い順に 100 件）の先頭に残り続ける。こうした予約が 100 件たまると、ほかの予約の回収が進まない。直すには本番のコードを変える必要があるので、このカードでは扱わない。

## 関係する知見

- L-175: 確かめる項目ごとに、その確認だけが捕まえる変異を入れて、テストが誤りを捕まえることを確かめる。
- L-179: 拒まれたときに「書かれていない」ことを、レコードの全体の一致で確かめる。
- L-616: 別の UID のパスを本来と同じ長さにして、別の確認が偶然に例外を出してテストが通ることを避ける。
- L-003: 削除の前にパスを確かめ、不正なら何も消さないことを確かめる。
- L-796: 期限の値が不正なときに、期限切れとして扱って確定や回収へ進まないことを確かめる。
