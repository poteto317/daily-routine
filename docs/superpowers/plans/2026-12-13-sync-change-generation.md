# 同期判定の変更カウンタ化 実装プラン

設計書: docs/superpowers/specs/2026-12-13-sync-change-generation-design.md（振る舞いの正はこの設計書）

各 Task はテストを先に書き、失敗を確認してから実装する。

実装後のレビューで次を変えた（以下のコード例は変更前のもの）: `renewLocalChangeGeneration` は公開せず、`saveSyncDataToLocal` も `markLocalDataChanged(時刻)` を呼ぶ。同期済みの世代の読み書きは、ユーザー未確定なら何もしない。移行の関数名は `markMigratedDataChanged`。

## Task 1: 変更の世代（lib/storage）

- [ ] `src/lib/storage/core-modules/localChangeGeneration.ts` を作る。`core-modules/storageIO.ts` と `core.ts` から `markLocalDataChanged`、`renewLocalChangeGeneration`、`getLocalChangeGeneration`、`getSyncedChangeGeneration`、`saveSyncedChangeGeneration`、`DIRTY_CHANGE_GENERATION` を公開し、`__tests__/storageIO.writeFailure.test.ts` の公開名の一覧を合わせる。
  - 循環 import を避けるため、世代を書いて失敗時に同期済みを消す処理は、`userScope` を読み込まない `core-modules/writeChangeGeneration.ts` に `writeNewChangeGeneration(generationKey: string, syncedKey: string)`（解決済みのキーを受け取る）として置く。下の `renewLocalChangeGeneration` はこれを呼ぶだけにし、`userScope.ts` も `getUserScopedKey` でキーを作ってこれを直接呼ぶ。

```ts
import { getUserScopedKey } from "./userScope";
import { runStorageWrite } from "./storageWrite";
import { setLocalDataUpdatedAt } from "./localDataUpdatedAt";
import {
  LOCAL_CHANGE_GENERATION_KEY,
  SYNCED_CHANGE_GENERATION_KEY,
  writeNewChangeGeneration,
} from "./writeChangeGeneration";

/** 未同期の変更があることを示す同期済み世代 */
export const DIRTY_CHANGE_GENERATION = "dirty";

/** 未保存は空文字 */
export const getLocalChangeGeneration = (): string => {
  if (typeof window === "undefined") return "";
  try {
    return (
      localStorage.getItem(getUserScopedKey(LOCAL_CHANGE_GENERATION_KEY)) ?? ""
    );
  } catch {
    return "";
  }
};

export const getSyncedChangeGeneration = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY));
  } catch {
    return null;
  }
};

export const saveSyncedChangeGeneration = (generation: string): void => {
  runStorageWrite(SYNCED_CHANGE_GENERATION_KEY, () => {
    localStorage.setItem(
      getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY),
      generation,
    );
  });
};

export const renewLocalChangeGeneration = (): void => {
  writeNewChangeGeneration(
    getUserScopedKey(LOCAL_CHANGE_GENERATION_KEY),
    getUserScopedKey(SYNCED_CHANGE_GENERATION_KEY),
  );
};

/** ローカルの変更として、世代と更新時刻を進める */
export const markLocalDataChanged = (): void => {
  renewLocalChangeGeneration();
  setLocalDataUpdatedAt(Date.now());
};
```

`writeChangeGeneration.ts`:

```ts
import { runStorageWrite } from "./storageWrite";

export const LOCAL_CHANGE_GENERATION_KEY = "local-change-generation";
export const SYNCED_CHANGE_GENERATION_KEY = "synced-change-generation";

/** 世代を新しい値にする。失敗したら同期済み世代を消して未同期の側に倒す */
export const writeNewChangeGeneration = (
  generationKey: string,
  syncedKey: string,
): void => {
  const saved = runStorageWrite(generationKey, () => {
    localStorage.setItem(
      generationKey,
      `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
  });
  if (saved || typeof window === "undefined") return;
  try {
    localStorage.removeItem(syncedKey);
  } catch {
    // 削除もできない環境では保存失敗の通知だけが残る
  }
};
```

- [ ] `storageItems.ts`: 更新時刻を書く条件（`shouldUpdateLocalDataTimestamp`）を満たすとき、値が変わった場合は `markLocalDataChanged()`、変わらない場合は `setLocalDataUpdatedAt(Date.now())`。「変わった」は、set 系では書く前の `localStorage.getItem(解決後のキー) !== JSON.stringify(value)`、remove 系では消す前の値が `null` でないこと。
- [ ] `userScope.ts` の `bumpLocalDataUpdatedAt(uid)`: 先に `writeNewChangeGeneration` を `uid` のキーで呼ぶ（キー名 2 つは `userScope.ts` に定数で持たず、`writeChangeGeneration.ts` で export して両方が使う）。
- [ ] `dataTransferHelpers.ts`、`useRoutines.ts`、`storageAllowanceItems.ts` の `setLocalDataUpdatedAt(Date.now())` を `markLocalDataChanged()` にする。`localData.ts` の `saveSyncDataToLocal` は、更新時刻を書く場合に `renewLocalChangeGeneration()` を先に呼ぶ（時刻は今のまま `data.lastModified ?? Date.now()`）。
- [ ] テスト `core-modules/__tests__/localChangeGeneration.test.ts`: 値が変わる保存で世代が変わる / 同じ値の保存と無いキーの削除では変わらない（更新時刻は進む） / `skipLocalDataUpdatedAt` と `withSyncBatch` 内では変わらない / 世代の書き込みだけが失敗すると同期済み世代が消え、更新時刻は進む / ユーザーごとに分かれる。移行で複写が無く移行済みの場合は世代が変わらないことも確かめる。移行・インポート・収支の枠は世代が変わることを既存のテストファイルに足して確かめる。`useRoutines.test.tsx` と `localData.test.ts` は `@/lib/storage/core` を丸ごとモックしているため、モックに `markLocalDataChanged` / `renewLocalChangeGeneration` を足し、呼ばれること（`skipTimestampUpdate` では呼ばれないこと）を確かめる。`useRoutines` の修復の期待は `markLocalDataChanged` に置き換える。

## Task 2: 判定と同期成功（features/sync）

- [ ] `remoteStatus.ts`:
  - 共通の比較（時刻の正規化と `hasRemoteChanges`、`isLocalNewer`）を 1 つの関数にする。
  - `refreshSyncStatusFromStoredRemote`: `hasLocalChanges = isLocalNewer && getSyncedChangeGeneration() !== getLocalChangeGeneration()`。ハッシュは計算しない。
  - `setSyncStatusFromComparison`: 最初に `const generation = getLocalChangeGeneration()` と控える。更新時刻が新しい場合は、今の判定をし、`saveSyncedChangeGeneration(hasLocalChanges ? DIRTY_CHANGE_GENERATION : generation)`。新しくない場合は、リモートも新しくなく `getSyncedChangeGeneration() === null` のときだけ `generation` を保存する。`getCurrentUserId() === null` なら保存しない。
- [ ] `upload.ts`: `prepareUploadData` で `collectLocalSyncData()` の直前に `generation` を控えて `PreparedUpload` に入れる。成功時、`getCurrentUserId() === userId` の場合だけ: `saveSyncedChangeGeneration(generation)`。世代が同じなら今までどおり `setLocalDataUpdatedAt(syncData.lastModified)` と成功状態。違えば更新時刻を書き戻さず（`syncData.lastModified` 以下なら `lastModified + 1` を書く）、成功状態の `hasLocalChanges` を `true`、`localLastModified` を `getLocalDataUpdatedAt()` にする（`buildUploadSuccessStatus` の結果を上書きする）。ユーザーが違う場合は今の動作のまま（世代は保存しない）。
- [ ] `download.ts`: `saveSyncDataToLocal` の直後、同じ同期区間で `saveSyncedChangeGeneration(getLocalChangeGeneration())`（`getCurrentUserId() === user.uid` の場合）。
- [ ] テスト（`features/sync/__tests__/changeGeneration.test.ts` と既存）: 保存の経路で `computeContentHash` が呼ばれない / 変更後は `true`、アップロード後は `false`、同じ値の書き直しでは `false` のまま / 送信中の変更は `true` で、更新時刻が書き戻されない / ダウンロード後は `false` / 監視の経路でハッシュ一致なら以後の保存の経路も `false`、不一致なら `true` / 集めている間に世代が変わっても同期済みにしない / ユーザーが変わったら世代を保存しない。更新時刻が新しくない場合は保存済みの同期済み世代を上書きせず未保存なら控えた値を保存する / ハッシュ未保存なら `dirty` / ユーザー未確定なら保存しない / 送信中の変更で `localLastModified` が今の更新時刻になる / 送信中のユーザー切り替えでは状態も今の動作のまま / ダウンロード中のユーザー切り替えでは保存しない。`scheduleRefreshSyncStatus.test.ts` は `collectLocalSyncData` の呼び出し回数を refresh の回数として数えているので、観測点を `getLocalLastModified`（refresh 1 回につき 1 回）に差し替える。既存の `remoteStatus*.test.ts` は判定の期待を変えずに通す（保存の経路のテストは世代を用意する形に直してよい）。

## Task 3: 文書

- [ ] `docs/04-reference/features.md` のキー一覧に 2 キーを足す（このファイルに `prettier --write` は掛けない）。
- [ ] `docs/02-development/architecture.md` の `localDataUpdatedAt.ts` の表の近くに `localChangeGeneration.ts` と、保存の経路は世代・監視と最新同期はハッシュで判定することを足す（`prettier --write` は掛けない）。
- [ ] `docs/02-development/sync-indicator-investigation.md` に世代の判定を追記する。
- [ ] `npm test && npm run lint && npm run typecheck && npm run build`。
