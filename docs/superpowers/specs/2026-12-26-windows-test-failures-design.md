# Windows で残るテストの失敗を直す

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/148?project=8

## 現状

Windows の作業フォルダで `npm test` を実行すると 7 件が失敗する。原因は 2 つある。どちらもテストの対象のコードの不具合ではない。

### 改行コード（4 件）

`ciActionsPinned` 1 件、`dependabotNpm` 2 件、`rulesConsistency` 1 件。

リポジトリに記録されているテキストは、すべて LF になっている（`git ls-files --eol` で確認）。Git for Windows の `core.autocrlf=true` で取り出すと、作業フォルダでは CRLF になる。これらのテストは `.github/` の YAML と `firestore.rules` を LF の前提で照合するため、行末に `\r` が残って一致しない。
`.prettierrc` は `endOfLine: "lf"` なので、`prettier --check` も同じ理由で警告を出す。

### NODE_ENV の差し替え（3 件）

`proxyCsp` 1 件、`serviceWorkerRegistration` 2 件。

テストは `Object.defineProperty(process.env, "NODE_ENV", …)` で値を差し替えている。Jest の `process.env` は Proxy で、Windows では大文字と小文字を区別しないよう、読み取りに別の対応表を使う（jest-util の `createProcessEnv`）。対応表は代入（`set`）と削除では更新されるが、`defineProperty` では更新されない。このため、差し替えても読み取りは元の値のままになる。

## 決めたこと

1. `.gitattributes` を追加し、`* text=auto eol=lf` で、どの OS でも LF で取り出す。テストごとに `\r` を取り除く方法は、新しいテストで同じ問題が起きるので採らない。
2. `NODE_ENV` の差し替えは、`Object.defineProperty` をやめて `Reflect.set(process.env, "NODE_ENV", 値)` にする。代入と同じ動きで、どの OS でも読み取りに反映される。直接の代入は、型の上で `NODE_ENV` が読み取り専用のため使えない。
3. 差し替えの補助関数は、2 つのテストファイルに今あるものを直す。共通化はしない。
4. この作業フォルダのファイルは、記録された中身に合わせて CRLF から LF に直す。`.gitattributes` は、既に取り出したファイルを自動では直さない。

## 範囲に含めないこと

- テストの対象のコード（`src/proxy.ts`、`src/hooks/serviceWorkerRegistration.ts`）の変更。
- 利用者の Git の設定（`core.autocrlf`）の変更。

## 受け入れ条件

- Windows の作業フォルダで `npm test` が全件成功する。
- `git ls-files --eol` で、作業フォルダに CRLF のテキストが無い。
- リポジトリに記録されている既存のファイルの中身は、`.gitattributes` の追加では変わらない。
- `core.autocrlf=true` で新しく取り出しても、テキストが LF になる。
