# 本番の HTML を東京で生成する 実装プラン

設計書: `docs/superpowers/specs/2026-12-26-vercel-region-tokyo-design.md`（スクラムかんばん #142）

## Task 1: 地域を指定する

ファイル: `vercel.json`（新規）、`tools/__tests__/deploymentConfig.test.ts`

- [ ] テストを足し、`vercel.json` が無いために失敗することを確かめる。

  ```ts
  it("Vercel の関数を東京で動かす", () => {
    const vercel = JSON.parse(readConfig("vercel.json")) as {
      regions?: string[];
    };

    expect(vercel.regions).toEqual(["hnd1"]);
  });
  ```

- [ ] `vercel.json` を作り、テストが通ることを確かめる。

  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "regions": ["hnd1"]
  }
  ```

## Task 2: 手順書に書く

ファイル: `README.md`

- [ ] 「デプロイ」の「フロントエンド」に、関数の地域と確かめ方を足す。

## Task 3: 検証と計測

- [ ] `npm run verify` に含まれる検査をすべて実行する（独立した検査は並行してよい）。
- [ ] 最新の `origin/main` に rebase し、検査を通し直す。
- [ ] 配布の直前に `git fetch` し、配布するコミットが `origin/main` を含むことを確かめる。本番で動いている版（配布の URL と作成時刻）と、それに当たるコミットを記録する。
- [ ] 変更をコミットし、利用者の確認（戻す配布と、本番にまだ出ていない main の変更も一緒に出ることを含む）を取ってから本番に配布する。Vercel CLI は `.gitignore` を除外に使わないので、対象のコミットを一時的な git ワークツリーに取り出し、`.vercel/project.json` だけを写して、そこで `vercel --prod` を実行する。終わったらワークツリーを消す。
- [ ] 配布した URL を記録し、計測の前後に、本番がその配布のままかを確かめる。別の配布に替わっていたら、計測を無効とする。
- [ ] `x-vercel-id` を見て、`/` の応答時間を設計書の「現状」と同じ方法で 15 回ずつ 2 度測る。`hnd1::hnd1` で始まり、かつ中央値がどちらも 275ms より短いときだけ、前後の値を PR に書いて取り込む。
- [ ] 戻す直前にも、本番が自分の配布のままかを確かめる。替わっていたら、戻す配布をしない。
- [ ] どちらかを満たさなければ、変更全体を取り込まず、記録した版のコミットを同じ手順（一時的なワークツリーと `.vercel/project.json` の写し）で配布し直す。`x-vercel-id` が `hnd1::iad1` に戻ったことを確かめる。
