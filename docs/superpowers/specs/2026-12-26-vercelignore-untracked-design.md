# Vercel への配布で git の管理外のファイルを送らない

カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/145?project=8

## 現状

Vercel CLI は `.gitignore` を除外に使わず、CLI に組み込みの一覧と `.vercelignore` だけを使う（65.15.0 の実装と実測で確認）。

作業フォルダで `vercel deploy --dry --json --prod`（送信も配布もしない）を実行すると、対象は 5,285 件で、うち 1,581 件が git の管理外だった。

| 場所                                                       | 件数  |
| ---------------------------------------------------------- | ----- |
| `.claude/`（作業記録、手元の設定）                         | 1,521 |
| `.superpowers/`                                            | 35    |
| カバレッジ、テストの報告、ビルドの生成物、`AGENTS.md` など | 25    |

環境変数や鍵のファイルは含まれていなかった。ただし、`*.pem` や `serviceAccount*.json` を作業フォルダに置くと送られる。

## 決めたこと

1. `.vercelignore` に、`.gitignore` の全ルールを同じ順で写す。見つかった場所だけを足すと、`.gitignore` に後から足したものや鍵のファイルが漏れる。
2. `.claude/` と `.superpowers/` も足す。`.gitignore` にあるのは `.claude/dev-flow/` だけで、`.claude/` の残りと `.superpowers/` は、手元の除外設定で管理外になっている。
3. 2 つのファイルのずれを `tools/__tests__/deploymentConfig.test.ts` で検出する。「!」の戻しは順番で意味が変わるため、並びも比べる。`.vercelignore` だけにある「!」で除外が打ち消されていないことも確かめる。
4. 前からある `.env.local` の行は、写した `.env*` に含まれるので消す。

生成物（`public/sw.js`、`public/firebase-messaging-sw.js`、`next-env.d.ts` など）はビルドで作られる。これらを含まない git ワークツリーからの配布（PR 165）が本番で動いているので、送らなくてよい。

## 範囲に含めないこと

- 過去の配布で送ったファイルの削除。
- 本番への配布。次の配布から効く。
- git の管理外で、どの除外ルールにも当たらない新しいファイル。`git status` に出るので、配布の前に気付ける。

## 受け入れ条件

- 作業フォルダでの `vercel deploy --dry --json --prod` の対象に、git の除外ルール（`.gitignore` と手元の除外設定）に当たるファイルが無い。中身を送らない空のフォルダの項目と、`git status` に出る新しいファイルは数えない。
- 変更前に送っていた、git で管理しているファイルは、変更後もすべて対象に残る。
- `.gitignore` だけにルールを足すと、テストが失敗する。
