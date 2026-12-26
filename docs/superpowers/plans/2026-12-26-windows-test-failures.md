# Windows で残るテストの失敗を直す 実装プラン

**Goal:** Windows の作業フォルダで `npm test` を全件成功させる。

**設計書:** `docs/superpowers/specs/2026-12-26-windows-test-failures-design.md`

**気をつける知見:** L-138（行末に残る `\r`）、L-013（書き戻しで中身を変えない）、L-643（差し替えの復元は `finally`・`afterEach` で行う）

## タスク 1: NODE_ENV の差し替え

- [x] `npx jest src/__tests__/proxyCsp.test.ts src/hooks/__tests__/serviceWorkerRegistration.test.ts` が Windows で 3 件失敗することを確かめる。
- [x] `src/__tests__/proxyCsp.test.ts` の `setNodeEnv` の `Object.defineProperty` を次に変える。`undefined` のときに削除する分岐と `afterEach` の復元は変えない。

```ts
// Windows の Jest の process.env は、defineProperty で入れた値を読み取りに反映しない
Reflect.set(process.env, "NODE_ENV", value);
```

- [x] `src/hooks/__tests__/serviceWorkerRegistration.test.ts` の `withNodeEnv` を次に変える。

```ts
const withNodeEnv = async (value: string, run: () => Promise<void>) => {
  const original = process.env.NODE_ENV;
  // Windows の Jest の process.env は、defineProperty で入れた値を読み取りに反映しない
  Reflect.set(process.env, "NODE_ENV", value);
  try {
    await run();
  } finally {
    Reflect.set(process.env, "NODE_ENV", original);
  }
};
```

- [x] 同じコマンドが全件成功することを確かめる。

## タスク 2: 改行コード

- [x] `npx jest src/__tests__/ciActionsPinned src/__tests__/dependabotNpm src/features/api-key/__tests__/rulesConsistency` が、CRLF の作業フォルダで 4 件失敗することを確かめる。
- [x] ルートに `.gitattributes` を作る。

```gitattributes
# どの OS でも LF で取り出す（設定ファイルを読むテストと Prettier が LF を前提にしている）
* text=auto eol=lf
```

- [x] 作業フォルダの、記録が LF で作業フォルダが CRLF のファイルから `\r` を取り除く。その後、`git status` に関係の無い変更が出ず、`git ls-files --eol` に `w/crlf` と `w/mixed` が無いことを確かめる。
- [x] 同じコマンドが全件成功することを確かめる。
- [x] `core.autocrlf=true` の新しいクローンで、このコミットを取り出したファイルに `w/crlf` が無いことを確かめる。

## タスク 3: 検証

- [x] Windows の作業フォルダで全テスト、`npm run lint`、`npm run typecheck`、`npm run build` が通ることを確かめる。
