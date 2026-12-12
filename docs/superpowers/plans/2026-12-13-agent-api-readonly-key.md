# agent API キーの読み取り専用スコープ 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。手順はチェックボックス（`- [ ]`）。

**Goal:** キー発行時に読み取り専用を選べ、読み取り専用キーの書き込み API を 403 で拒む（カード #79）。

**Architecture:** `apiKeys/{hash}` に任意の欄 `scope: "read"` を足す。サーバーは欄があれば読み取り専用とし、`list` 以外を拒否する。ルールは `scope` が無いか `"read"` の作成だけ許可する。画面はチェックボックスで選ぶ。

**Tech Stack:** Firebase Functions（TypeScript）、Firestore ルール、Next.js / React、Jest

**設計書:** `docs/superpowers/specs/2026-12-13-agent-api-readonly-key-design.md`

## Global Constraints

- サーバー: `scope` の欄が無い → 読み書き可。欄がある → 値が何でも読み取り専用。
- 読み取り専用キーで許可するのは `route.action === "list"` だけ。他は 403 `read_only_key`。判定は認証・ルート解決の後、操作（入力検証・データの読み書き）の前。
- クライアントは読み取り専用のときだけ `scope: "read"` を書く。読み書き可のキーは `scope` を書かない。
- テストは `npm test -- <パス>`。テストを先に書いて失敗を確かめる。
- 実装者はコミットしない（後段の `/commit-ja`）。
- コードのコメントは日本語。

---

### Task 1: サーバーの判定と Firestore ルール

**Files:**

- Modify: `firebase-functions/src/agentApi/{apiKeyLookup,handlerDeps,firestoreDeps,authenticate,handler,errors}.ts`
- Modify: `firestore.rules`、`firebase-functions/README.md`
- Test: `firebase-functions/src/agentApi/__tests__/{apiKeyLookup,authenticate,handler,firestoreDeps,executeOperation,endToEnd,workoutEndToEnd}.test.ts`、`src/features/api-key/__tests__/rulesConsistency.test.ts`

**Interfaces:**

- Produces: `type ResolvedApiKey = { uid: string; readOnly: boolean }`、`resolveApiKey(db, key, options): Promise<ResolvedApiKey | null>`（旧 `resolveUidByApiKey` を改名）、`HandlerDeps.resolveKey: (key: string) => Promise<ResolvedApiKey | null>`（旧 `resolveUid`）、`authenticate(authorization, resolveKey): Promise<ResolvedApiKey>`、`readOnlyKey(): ApiError`

- [ ] **Step 1: 失敗するテストを書く**

`apiKeyLookup.test.ts`: import と呼び出しを `resolveApiKey` に置き換え、成功時の期待値を `.resolves.toBe("user-1")` から `.resolves.toEqual({ uid: "user-1", readOnly: false })` にする。次を追加する。

```ts
it.each(["read", "write", null, 1])(
  "scope が %p のキーは読み取り専用にする",
  async (scope) => {
    const { db } = fakeDb({ [hashApiKey(VALID_KEY)]: validDoc({ scope }) });
    await expect(resolveApiKey(db, VALID_KEY, { nowMs: NOW })).resolves.toEqual(
      {
        uid: "user-1",
        readOnly: true,
      },
    );
  },
);
```

`authenticate.test.ts` / `handler.test.ts` / `firestoreDeps.test.ts` / `executeOperation.test.ts` / `endToEnd.test.ts` / `workoutEndToEnd.test.ts`: `resolveUid` を `resolveKey` に置き換え、解決結果を `"u1"` から `{ uid: "u1", readOnly: false }` にする（結果を比べる箇所は `toBe` を `toEqual` にする）。`handler.test.ts` に追加する。

```ts
describe("読み取り専用キー", () => {
  const readOnlyDeps = () =>
    makeDeps({
      resolveKey: jest.fn().mockResolvedValue({ uid: "u1", readOnly: true }),
    });

  it("GET は通る", async () => {
    const res = await run(readOnlyDeps(), makeReq());
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it.each([
    ["POST", "/budget/categories"],
    ["PATCH", "/budget/categories/c1"],
    ["DELETE", "/budget/categories/c1"],
  ])(
    "%s %s は不正な body でも 403 で、読み書きしない",
    async (method, path) => {
      const deps = readOnlyDeps();
      const res = await run(deps, makeReq({ method, path, body: "invalid" }));
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: { code: "read_only_key", message: expect.any(String) },
      });
      expect(deps.readData).not.toHaveBeenCalled();
      expect(deps.runWrite).not.toHaveBeenCalled();
    },
  );

  it("存在しないルートは 403 ではなく 404", async () => {
    const res = await run(
      readOnlyDeps(),
      makeReq({ method: "POST", path: "/nope/x" }),
    );
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
```

`rulesConsistency.test.ts`: `EXPECTED_API_KEYS_BLOCK` の該当 2 行を次にする。

```
        && request.resource.data.keys().hasOnly(["uid", "createdAt", "expiresAt", "scope"])
        && (!("scope" in request.resource.data) || request.resource.data.scope == "read");
```

- [ ] **Step 2: 失敗を確かめる**

Run: `npm test -- firebase-functions/src/agentApi src/features/api-key/__tests__/rulesConsistency.test.ts`
Expected: FAIL（`resolveApiKey` が無い、403 にならない、ルールの不一致）

- [ ] **Step 3: 実装する**

`apiKeyLookup.ts`: 型を足し、`ResolveUidByApiKeyOptions` を `ResolveApiKeyOptions` に改名し、直上のコメントを「uid と権限を解決する」に直し、関数名を `resolveApiKey`、戻り値の型を `Promise<ResolvedApiKey | null>` にして、末尾の `return uid;` を置き換える。

```ts
export type ResolvedApiKey = { uid: string; readOnly: boolean };

// 末尾
// scope の欄があれば、値が何でも読み取り専用にする（未知の値を書き込み可にしない）
return { uid, readOnly: data.scope !== undefined };
```

`handlerDeps.ts`:

```ts
import type { ResolvedApiKey } from "./apiKeyLookup";
// HandlerDeps の resolveUid を置き換える
resolveKey: (key: string) => Promise<ResolvedApiKey | null>;
```

`firestoreDeps.ts`: `resolveUid:` を `resolveKey:`、`resolveUidByApiKey` を `resolveApiKey` にする。

`authenticate.ts`:

```ts
/** Authorization ヘッダの Bearer キーから uid と権限を解決する。解決できなければ 401 */
export const authenticate = async (
  authorization: string | undefined,
  resolveKey: HandlerDeps["resolveKey"],
): Promise<ResolvedApiKey> => {
  const key = extractBearerToken(authorization);
  if (!key) throw unauthorized();
  const resolved = await resolveKey(key);
  if (!resolved) throw unauthorized();
  return resolved;
};
```

`errors.ts`:

```ts
/** 読み取り専用キーで一覧取得以外を要求したとき */
export const readOnlyKey = (): ApiError =>
  new ApiError(
    403,
    "read_only_key",
    "このキーは読み取り専用のため書き込めません",
  );
```

`handler.ts`:

```ts
const { uid, readOnly } = await authenticate(
  req.headers.authorization,
  deps.resolveKey,
);
const route = matchRoute(req.method, req.path);
// 許可するのは一覧取得だけ。操作が増えても既定で拒否する
if (readOnly && route.action !== "list") throw readOnlyKey();
```

`firestore.rules` の `apiKeys` の `create` の最後の行を、Step 1 の 2 行にする。直前のコメントに「`scope` は読み取り専用キーだけ `"read"`」を足す。

`firebase-functions/README.md` の「1. `agentApi`」に追加する。

```markdown
- キーは発行時に読み取り専用を選べます（`apiKeys` の `scope: "read"`）。読み取り専用キーは一覧取得だけでき、他の操作は 403 `read_only_key` になります。
- デプロイは **Functions → Firestore ルール** の順に行います。ルールを先に出すと、`scope` を見ない古い関数で読み取り専用キーが書き込めます。
- `scope` を判定しない版の関数へ戻すときは、先に読み取り専用キーを失効させます。
```

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test -- firebase-functions/src/agentApi src/features/api-key/__tests__/rulesConsistency.test.ts && npm run typecheck && (cd firebase-functions && npm run build)`
Expected: すべて成功

- [ ] **Step 5: ルールをエミュレーターで確かめる**

`firebase emulators:exec --only firestore,auth --project demo-rules "node <一時スクリプト>"` で、認証したユーザーによる `apiKeys` の create が次のとおりになることを確かめる（一時スクリプトはリポジトリの外に置き、コミットしない）: `scope` なしは成功、`scope: "read"` は成功、`scope: "write"` は拒否。エミュレーターを起動できない場合は、この 3 点をデプロイ後の確認手順として PR 本文に書き、未確認と報告する。

---

### Task 2: 発行時の選択（クライアント）

**Files:**

- Modify: `src/features/api-key/{apiKeyRepository,apiKeyService,useApiKeyCommands,useApiKeyState}.ts`、`components/{ApiKeyPanel,IssuedApiKeyPanel}.tsx`、`locales/ja.json`、`docs/03-testing/test-matrix.md`
- Create: `src/features/api-key/components/ApiKeyReadOnlyCheckbox.tsx`
- Test: `src/features/api-key/__tests__/`、`components/__tests__/`

**Interfaces:**

- Produces: `replaceApiKeyHash(uid, newHash, previousHashes, readOnly: boolean)`、`issueApiKey(readOnly: boolean): Promise<string>`、`type IssuedKey = { key: string; readOnly: boolean }`（`useApiKeyCommands.ts`）、`useApiKeyCommands({ hasKey, readOnly, setHasKey, setIssued, setError, onIssueStart })`、`useApiKeyState()` の戻り値に `readOnly`、`setReadOnly`、`issuedReadOnly`（`issuedKey: string | null` は維持）

- [ ] **Step 1: 失敗するテストを書く**

`apiKeyRepository.test.ts`: 既存の `replaceApiKeyHash` 呼び出しに第 4 引数 `false` を足し（`set` の期待値は変えない = `scope` を書かない）、次を足す。

```ts
it("読み取り専用なら scope: read を保存する", async () => {
  await replaceApiKeyHash("user-1", "hash-new", [], true);
  expect(mockBatch.set).toHaveBeenCalledWith(
    { path: "apiKeys/hash-new" },
    expect.objectContaining({ scope: "read" }),
  );
});
```

`apiKeyService.test.ts`: `issueApiKey()` を `issueApiKey(false)` にし、`replaceApiKeyHash` の期待引数の末尾に `false` を足す。`issueApiKey(true)` で末尾が `true` になるテストを足す。

`useApiKeyCommands.test.ts`: `setup` の引数の `setIssuedKey` を `setIssued` にし、`readOnly: false` を足す。成功時の期待値は `{ key: "drk_new", readOnly: false }`。`readOnly: true` で `issueApiKey(true)` が呼ばれ、`{ key: "drk_new", readOnly: true }` が渡るテストを足す。失効では `setIssued(null)`。

`useApiKeyState.flows.test.ts`: `setReadOnly(true)` の後に発行すると `issueApiKey(true)` が呼ばれ、`issuedReadOnly` が true になるテストを足す。発行後にチェックを外しても `issuedReadOnly` は true のまま。

`ApiKeyPanel.test.tsx`（`useApiKeyState` をモックしている）: `baseState` に `readOnly: false`、`setReadOnly: jest.fn()`、`issuedReadOnly: false` を足し、チェックボックス（名前「読み取り専用のキーにする」）のクリックで `setReadOnly(true)` が呼ばれること、`checked` が `readOnly` を反映すること、`isWorking` のとき disabled であることを確かめる（値が発行に渡ることは flows テストで確かめる）。既存の `IssuedApiKeyPanel.test.tsx` の render にも `readOnly` を足す。`IssuedApiKeyPanel.test.tsx`: `readOnly` が true なら「権限: 読み取り専用」、false なら「権限: 読み書き可」。

- [ ] **Step 2: 失敗を確かめる**

Run: `npm test -- src/features/api-key`
Expected: FAIL

- [ ] **Step 3: 実装する**

`apiKeyRepository.ts`:

```ts
export const replaceApiKeyHash = async (
  uid: string,
  newHash: string,
  previousHashes: string[],
  readOnly: boolean,
): Promise<void> => {
  const batch = writeBatch(getFirestoreInstance());
  batch.set(apiKeyRef(newHash), {
    uid,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + API_KEY_TTL_MS),
    // 読み書き可のキーは欄を書かない（サーバーは欄の有無で判定する）
    ...(readOnly ? { scope: "read" } : {}),
  });
  // 以降は現行のまま
```

`apiKeyService.ts`: `issueApiKey = async (readOnly: boolean)` にし、`replaceApiKeyHash(user.uid, hash, previousHashes, readOnly)` を呼ぶ。

`useApiKeyCommands.ts`: `export type IssuedKey = { key: string; readOnly: boolean };` を足す。`Args` の `setIssuedKey` を `setIssued: (issued: IssuedKey | null) => void` にし、`readOnly: boolean` を足す。`handleIssue` の中は `setIssued({ key: await issueApiKey(readOnly), readOnly });`、依存配列に `readOnly` と `setIssued`。失効は `setIssued(null)`。

`useApiKeyState.ts`:

```ts
const [issued, setIssued] = useState<IssuedKey | null>(null);
const [readOnly, setReadOnly] = useState(false);
const issuedKey = issued?.key ?? null;
// useApiKeyCommands に readOnly と setIssued を渡す
// 戻り値に readOnly, setReadOnly, issuedReadOnly: issued?.readOnly ?? false を足す
```

`ApiKeyReadOnlyCheckbox.tsx`:

```tsx
import texts from "../locales/ja.json";

type Props = {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

/** 次に発行するキーを読み取り専用にするかの選択 */
export const ApiKeyReadOnlyCheckbox = ({
  checked,
  disabled,
  onChange,
}: Props) => (
  <label className="mb-3 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-800">
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className="h-4 w-4"
    />
    {texts.readOnlyLabel}
  </label>
);
```

`ApiKeyPanel.tsx`: `ApiKeyActionButtons` の直前に置く（`disabled={isWorking || hasKey === null}`）。`IssuedApiKeyPanel` に `readOnly={issuedReadOnly}` を渡す。

`IssuedApiKeyPanel.tsx`: `readOnly: boolean` を受け、キーの入力欄の上に出す。

```tsx
<p className="mt-2 text-xs text-gray-700 dark:text-gray-800">
  {readOnly ? texts.issuedScopeReadOnly : texts.issuedScopeFull}
</p>
```

`ja.json`:

```json
"readOnlyLabel": "読み取り専用のキーにする",
"issuedScopeReadOnly": "権限: 読み取り専用",
"issuedScopeFull": "権限: 読み書き可",
```

`test-matrix.md`: 24-5 の次の行に「24-6 読み取り専用キーの発行と書き込みの拒否（403）」を同じ列の形式で足す。

- [ ] **Step 4: 通ることを確かめる**

Run: `npm test && npm run lint && npm run typecheck && npm run format:check && npm run build`
Expected: すべて成功

---

## PR 本文への引き継ぎ（`/pr-ja`）

- デプロイは Functions → Firestore ルールの順。
- `scope` を判定しない版の Functions へ戻す前に、読み取り専用キーを失効させる。
- エミュレーターで確かめられなかった場合は、デプロイ後の確認手順（`scope` なしと `"read"` の create は可、他の値は不可）。
