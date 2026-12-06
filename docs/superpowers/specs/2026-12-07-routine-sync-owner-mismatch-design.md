# ルーティン通知の同期で、端末登録の持ち主が食い違ったときの残りの経路のテスト 設計書

## 背景

ルーティンの通知の設定は、`syncRoutinesToFirebase`（`src/features/routine/helpersSync.ts`）が端末の FCM トークンと一緒に Functions へ送る。サーバーが「この端末登録は別の利用者のもの」（403、`code: "subscription-owner-mismatch"`）と返したときは、`syncForOwner` がトークンを取り直して 1 回だけ送り直す（44〜64 行目）。

- 45 行目: 食い違いを受けた直後に利用者が変わっていたら、送り直さない。
- 47〜48 行目: トークンを取り直し、その待ちの間に利用者が変わっていたら、送り直さない。
- 49〜52 行目: 取り直したトークンが元と同じなら、`deleteFCMToken` で端末登録を消してから、もう一度取り直す。削除が失敗するか、削除の待ちの間に利用者が変わっていたら、送り直さない。
- 53〜55 行目: 最後に得たトークンが空か元と同じか、利用者が変わっていたら、送り直さない。
- 57〜64 行目: 送り直しの結果が `true` のときだけ成功にする（2 回目も食い違いなら失敗）。

また、`syncRoutinesToFirebase` は、送信を `syncQueue` の後ろにつないで順に送り（85〜88 行目）、宛先の URL が読めないなどの例外は `false` にする（89〜91 行目）。

2026-12-06 のカバレッジの確認で、45〜55 行目の失敗の側と 89〜91 行目は、どのテストからも実行されていなかった（カード #45）。既存のテスト（`routineHelpers.sync.test.ts`）は「削除して取り直したら成功」と「別の理由の 403」だけを確かめている。古いトークン、空のトークン、別の利用者のトークンを送る誤りが入っても気づけないので、テストを足す。本番のコードは変えない。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。既存のテストの書き方（日本語のテスト名、`global.fetch` の差し替え、`routineHelpers.test.setup` の `mockGetFCMToken`・`mockAuth`・`makeAuthUser`）に合わせる。
2. **足すテストは、ファイルの末尾に新しい `describe("所有者不一致の後の再登録")`（ケース 1〜9・12。ケース 12 は PR レビューで足した）と `describe("同期の宛先の例外と送信の順序")`（ケース 10・11）に分けてまとめる。** 前者の `fetch` の既定（403 の食い違い）は再登録の経路だけの前提なので、宛先の例外と送信の順序のケースは、`fetch` の既定が成功の別の `describe` に置く（SRP の確認で分けた）。どちらも `beforeEach` で `setupRoutineHelpersDefaults()` のあと、前者は `getFCMToken` と `deleteFCMToken` の偽物を、後者は `getFCMToken` の偽物だけを（ケース 10・11 は `deleteFCMToken` を使わない）`mockReset()` して前のテストの `mockResolvedValueOnce`・`mockImplementationOnce` の残りを捨ててから、既定の値（「確かめるケース」の冒頭）を決める。`setupRoutineHelpersDefaults` の `jest.clearAllMocks()` は呼び出しの記録だけを消し、`mockResolvedValueOnce` で積んだ値は残る。途中で止まる経路のテストは積んだ値を使い切らないので、捨てないと次のテストへ漏れる。
3. **利用者が変わる時点は、モックの実装の中で変える。** `fetch`・`getFCMToken`・`deleteFCMToken` のどれかが呼ばれている間に `mockAuth.currentUser` と `setCurrentUserId` を変え、既存のテスト（「認証情報の取得中にセッションが変わったら送信しない」）と同じく、別の利用者（`new-owner`）と、同じ UID の別のセッション（`routine-owner` の新しいオブジェクト）に加え、アプリの UID だけが変わる（`setCurrentUserId` だけを変える）場合の 3 つを確かめる（3 つ目はローカルレビューで足した）。本番は `auth.currentUser === owner`（同じオブジェクト）と `getCurrentUserId() === owner.uid` の両方を見るので、同じ UID でもセッションが変われば送らない。
4. **送り直さないことは、`fetch` が 1 回だけであることで確かめる。** さらに、どこで止まったかを取り違えないよう、`getFCMToken` と `deleteFCMToken` の呼ばれた回数も確かめる（L-187: 後ろの確認が同じ結果を返すので、前の確認を消しても結果の `false` は変わらない。回数の違いでだけ見分けられる）。
5. **初期値の選び方で、確認ごとに「その確認だけが止める」状態を作る（L-167・L-616）。** 例: 取り直しの待ちの間に利用者が変わるケースでは、取り直したトークンを元と同じにする。48 行目の確認が無ければ削除へ進むので、`deleteFCMToken` が呼ばれないことで 48 行目を固定できる。
6. **同期の順序は、1 回目の送信が終わるまで 2 回目の送信が始まらないことで確かめる。** 1 回目の `fetch` を保留にしたまま 2 回目を呼び、`setTimeout(0)` で待ちを流してから `fetch` が 1 回だけであること（数える時点はケース 11 を参照）、1 回目を終えると 2 回目が送られ、送った本文が呼んだ順（1 回目のルーティン、2 回目のルーティン）であることを確かめる。
7. **`notificationSyncTransport.ts` の未実行の分岐（14 行目の `url.search`・`url.hash`、40 行目の `result?.code` の `?.`）は範囲外とする。** カードの範囲は `helpersSync.ts` の 45〜55・89〜91 行目。

## 代替

- **`syncForOwner` を公開して直接テストする。** 本番のコードを変えることになり、カードの範囲（テストを足す）を超える。採らない。
- **既存の `describe("syncRoutinesToFirebase の失敗経路と応答の検証")` に足す。** その `beforeEach` は `mockGetFCMToken` の積んだ値を捨てないので、途中で止まる経路のテストを足すと、後ろの既存のテストへ値が漏れる。既存の `beforeEach` を変えるより、新しい `describe` に分ける方が影響が小さい。

## 確かめるケース

ケース 1〜9・12 の既定（`beforeEach`）は、`getFCMToken` が `mockResolvedValue("old-device")`（すべての呼び出しで `old-device`）、`fetch` が `mockImplementation` で 403 の食い違い（`{ code: "subscription-owner-mismatch" }`）、`deleteFCMToken` が `true`。ケース 10・11 の既定は、`getFCMToken` が `device`、`fetch` が成功。各ケースは、既定と違う呼び出しと、その位置に届くまでの前の呼び出し（既定と同じ値）を `mockResolvedValueOnce`・`mockImplementationOnce` で積む（Once の値は呼ばれた順に使われるので、前の呼び出しの値を省くと、n 回目に置くつもりの値が前にずれる）。以下の「n 回目」は `getFCMToken` の呼び出しの順番（1 回目は最初の送信のトークン、2 回目は食い違いの後の取り直し、3 回目は削除の後の取り直し）。`fetch` は `mockFetch`、送った本文の `token` は `JSON.parse(mockFetch.mock.calls[n][1].body).token` で見る。

利用者が変わらないケース（3・5・6）は、確かめる確認が無ければ送り直しに届く値を後ろに積んでおく（決めたこと 5）。こうすると、変異を入れたときに回数だけでなく `fetch` の回数（送り直したか）でも落ちる。利用者が変わるケース 1・2・4 は、変わった状態がその後も残り、ある確認を外しても後ろの `isCurrentOwner` が必ず止めるので、送り直しは起きない。これらは呼ばれた回数でだけ見分ける（L-187）。後ろに値を積んでも使われないので積まない。ケース 7 は 53 行目の後に確認が無いので、変異 8 で送り直しに届くよう 2 回目の `fetch` に成功を積む（ケース 3・5・6 と同じ扱い）。

1. 1 回目の `fetch` の中で利用者が変わり（`new-owner`・`routine-owner`・アプリの UID だけ。3 通り目の「アプリの UID だけ」はローカルレビューで足した）、403 の食い違いを返す → `false`。`fetch` は 1 回、`getFCMToken` は 1 回（取り直さない）、`deleteFCMToken` は呼ばれない。
2. 2 回目の `getFCMToken` の中で利用者が変わり（3 通り）、`old-device` を返す → `false`。`fetch` は 1 回、`getFCMToken` は 2 回、`deleteFCMToken` は呼ばれない。
3. 2 回目は既定の `old-device`、`deleteFCMToken` が `false`、3 回目は `new-device`、2 回目の `fetch` は成功 → `false`。`fetch` は 1 回、`getFCMToken` は 2 回、`deleteFCMToken` は 1 回。
4. 2 回目は既定の `old-device`、`deleteFCMToken` の中で利用者が変わり（3 通り）`true` を返す → `false`。`fetch` は 1 回、`getFCMToken` は 2 回（削除の後に取り直さない）。
5. 2 回目は既定の `old-device`、3 回目が `null` → `false`。`fetch` は 1 回、`getFCMToken` は 3 回、`deleteFCMToken` は 1 回。
6. 2 回目・3 回目とも既定の `old-device` → `false`。`fetch` は 1 回、`getFCMToken` は 3 回、`deleteFCMToken` は 1 回。
7. 2 回目は既定の `old-device`、3 回目の `getFCMToken` の中で利用者が変わり（3 通り）、`new-device` を返す。2 回目の `fetch` は成功 → `false`。`fetch` は 1 回、`getFCMToken` は 3 回、`deleteFCMToken` は 1 回（`deleteFCMToken` の回数はローカルレビューで足した）。
8. 2 回目が `new-device`、2 回目の `fetch` は成功 → 削除せずに `new-device` で送り直し、`true`。`deleteFCMToken` は呼ばれず、送り直しは 1 回目と同じ URL・ヘッダーで、本文は `token` だけが `new-device` に替わる（宛先・ヘッダー・本文の確認はローカルレビューで足した）。
9. 2 回目は既定の `old-device`、3 回目が `new-device`（削除を通って送り直しに届く道筋にし、49 行目の変異の影響を受けないようにする）。2 回目の `fetch` も既定の 403 の食い違い → `false`（`"owner-mismatch"` を成功として返さない）。`fetch` は 2 回だけ（3 回目は送らない）、2 回目の本文の `token` は `new-device`。
10. `functionsUrl` が `"not a url"` → 例外を投げずに `false`。`getFCMToken` も `fetch` も呼ばれない。
11. `fetch` を、1 回目は保留にして手で終える実装、2 回目は成功にする。同期を 2 回続けて（1 回目はルーティン `[baseRoutine]`、2 回目は別の `id` のルーティン）呼び、`await new Promise((r) => setTimeout(r, 0))` で待ちを流してから、`fetch` が 1 回、`getFCMToken` が 1 回であることを確かめる（2 回目の呼び出しの直後に同期的に数えると、前の送信を待たない変異でも 2 回目の `fetch` は `getFCMToken`・`getIdToken` の待ちの後なので 1 回のままになり、変異を捕まえられない）。1 回目の `fetch` を成功で終えると 2 回目が送られ、両方 `true`、本文のルーティンは呼んだ順。途中の `expect` が落ちても 1 回目の `fetch` が保留のまま残ってモジュールの `syncQueue` が後ろのテストを止めないよう、`try`・`finally` で必ず 1 回目を終える。
12. 削除（`deleteFCMToken` が reject）と、削除の後の取り直し（3 回目の `getFCMToken` が reject）が例外になる（本番のどちらも失敗を例外で返す。PR レビューで足した） → どちらも `false`。`fetch` は 1 回、`getFCMToken` は 2 回と 3 回、`deleteFCMToken` は 1 回。続けて呼んだ同期は止まらず `true`。削除のほうは、確認が無ければ送り直しに届くよう 3 回目に `new-device`、2 回目の `fetch` に成功を積む。

## テスト

- ケース 1・2・4・7 は、利用者の変わり方（3 通り）の `it.each` にする（3 通り目の「アプリの UID だけ」はローカルレビューで足した）。
- 足した後、`npx jest src/features/routine/__tests__/routineHelpers.sync.test.ts --coverage --collectCoverageFrom='src/features/routine/helpersSync.ts'` で、`helpersSync.ts` の未実行の文と、0 の分岐が無くなることを確かめる。
- 本番のコードに次の変異を 1 つずつ入れ、狙ったケース（と行）だけが落ちることを確かめる。行番号を指定して書き換え、`diff` で狙いの行だけが変わったことを確かめてから実行し、書き戻した後は `cmp` で一致すること、テストが全部通ることを確かめる（L-175）。
  1. 45 行目の確認を消す → ケース 1（取り直しへ進み、`getFCMToken` が 2 回になる。48 行目が止めるので送り直さない）
  2. 48 行目の確認を消す → ケース 2（削除へ進み、`deleteFCMToken` が 1 回呼ばれる。50 行目が止めるので送り直さない）
  3. 49 行目の `replacement === token` を `true` にする → ケース 8（`deleteFCMToken` が呼ばれ、3 回目の `old-device` で止まって `false` になる）。ケース 9 は削除を通る道筋なので落ちない
  4. 50 行目の `!(await deleteFCMToken()) ||` を `(await deleteFCMToken(), false) ||` にする（削除の結果を無視する） → ケース 3（3 回目の `new-device` で送り直し、`fetch` が 2 回になる）
  5. 50 行目の `|| !isCurrentOwner(auth, owner)` を消す → ケース 4（3 回目の `getFCMToken` を取る。53 行目が止めるので送り直さない）
  6. 53 行目の `!replacement ||` を消す → ケース 5（`null` のトークンを送る）
  7. 53 行目の `replacement === token ||` を消す → ケース 6（同じトークンを送り直す）
  8. 53 行目の `|| !isCurrentOwner(auth, owner)` を消す → ケース 7（別の利用者のときに送る）
  9. 63 行目の `=== true` を消す（結果をそのまま返す） → ケース 9
  10. 85 行目の `syncQueue = syncQueue` を `syncQueue = Promise.resolve(false)` にする（前の送信を待たない） → ケース 11
  11. 90 行目の `return false;`（`catch` の中）を `throw new Error("sync failed");` にする → ケース 10（`"not a url"` で reject になる）
  12. 23 行目の `&& getCurrentUserId() === owner.uid` を消す → ケース 1・2・4・7 の「アプリの UID だけ」の 4 件（ローカルレビューで足した）
  13. 62 行目の送り直しの `routines` を `[]` にする → ケース 8（ローカルレビューで足した）
  14. 60 行目の送り直しの `idToken` を `""` にする → ケース 8（ローカルレビューで足した）
  15. 50 行目の `!(await deleteFCMToken())` を `!(await deleteFCMToken().catch(() => true))` にする（削除の例外を成功として扱う） → ケース 12 の「削除」（PR レビューで足した）
  16. 51 行目の `replacement = await getFCMToken();` を `replacement = await getFCMToken().catch(() => "fallback");` にする → ケース 12 の「削除の後の取り直し」（PR レビューで足した）
- `npm run verify` を通す。

## 影響範囲

テストだけを足す。本番の振る舞いは変わらない。`fetch`・FCM・Firebase Auth は偽物なので、本物の端末登録や Functions は確かめない（L-059）。

## 関係する知見

- L-167・L-187: 前の確認が無くても後ろの確認が同じ結果を返す多重の守りは、結果の値ではなく、呼ばれた回数の違いで見分ける。
- L-175: 変異の前提（適用されたか、狙いの行だけが変わったか、落ちた理由が狙いどおりか）を確かめる。
- L-616: 初期値の偶然の性質（取り直したトークンが元と違う、など）で、確認を外しても結果が変わらない状態を作らない。
- L-059: 偽物の `fetch`・FCM では、本物の端末登録の振る舞いは確かめない。

## 実装の後に変わった点

- ローカルレビューの第 1 周で、次の 3 つが分かり、テストを足した（`routineHelpers.sync.test.ts` は 40 件）。
  - 利用者の切り替えが、どのテストも Firebase のセッションとアプリの UID を同時に変えていたため、`isCurrentOwner` の `getCurrentUserId() === owner.uid` 側を消す変異（変異 12）が、どのテストでも落ちなかった。利用者の変わり方に「アプリの UID だけ」を足し、ケース 1・2・4・7 を 3 通りにした。
  - 送り直しの本文はトークンしか確かめておらず、送り直しの `routines` を `[]` にする変異（変異 13）と、`idToken` を空にする変異（変異 14）が落ちなかった。ケース 8 で、送り直しが 1 回目と同じ宛先・ヘッダーで、本文はトークンだけが違うことを確かめるようにした。
  - ケース 7 で `deleteFCMToken` が 1 回であることも確かめるようにした。
- 変異 12（23 行目）は「アプリの UID だけ」の 4 件、変異 13（62 行目）と 14（60 行目）はケース 8 だけが落ちた。変異 1〜11 も入れ直し、狙いのケースだけが落ちる（利用者が変わるケースは 3 件ずつ）ことを確かめた。
- PR レビューの第 1 周で、本番の `getFCMToken`・`deleteFCMToken` は失敗を例外で返すのに、取り直しと削除の例外の経路をどのテストも通っていないと分かった。今は 87 行目の `.catch(() => false)` が `false` にしているが、削除の例外を成功として扱う変異 15 と、取り直しの例外を別のトークンにする変異 16 が生き残っていた。ケース 12 の `it.each`（2 件）を足し（`routineHelpers.sync.test.ts` は 42 件）、変異 15・16 がそれぞれ狙いの 1 件だけを落とすことを確かめた。
