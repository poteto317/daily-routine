# カード100 Functions の起動処理を軽くする

[設計](../specs/2026-12-19-api-latency-design.md) の起動区間に絞る。L-7520・L-1710 に従う。

- [x] 変更前の firebase-functions/lib を別ディレクトリに保存する。Node 24 で外部通信なしにエントリの読み込みを計測する。
- [x] firebase-functions/src/index.ts を firebase-functions/options に切り替え、firebaseBootstrap.test.ts で登録と上限設定を検証する。
- [x] bugReport/onBugReportCreated.ts でデータ付きイベント受信後に handleBugReport.js を動的 import する。対応テストで登録時の読み込み抑止と既存の処理を確認する。
- [x] Functions のビルド、型、lint、Jest を実行する。新規プロセスで変更前後を交互に各11回比較し、SDK 読み込み有無、所要時間の中央値、実環境での再計測手順を記録する。

## 結果と再測定

Node 24.15.0 で変更前後をそれぞれ npm --prefix firebase-functions run build し、同じ node_modules を参照する別ディレクトリに lib をコピーした。各回新しい Node プロセスで performance.now() を require("./lib/index") の直前と直後に取得。順序を毎回反転し各11回。外部リクエストなし。

| 指標 | 変更前 | 変更後 |
| --- | ---: | ---: |
| 読み込み中央値 | 295.5 ms | 232.4 ms |
| require.cache 件数 | 1,097 | 805 |
| うち @anthropic-ai 配下 | 243 | 0 |
| 公開関数 | 4 | 4 |

ローカル起動処理は約21%短縮。ビルドした handleBugReport.js の動的 import でも関数を取得できた。Cloud Run 全体や本番応答の短縮率ではない。

1. 反映後、無通信の時間を確保し、Node fetch で認証付き GET を本文受信まで計測する。先頭を todo/lists と workout/exercises で交替し、直後に両方を再測定する。接続を閉じ、undici の beforeConnect、connected、sendHeaders、headers と本文受信の時刻だけを使う。
2. Cloud Logging の cloud_run_revision で agentapi に絞り、各要求の timestamp と httpRequest.latency を同一インスタンスの Starting new instance と STARTUP TCP probe 成功時刻に照合する。起動を伴う試行と既存インスタンスを分ける。
3. 起動以外も遅い場合は検証環境で resolveKey 内のキー読取、アカウント確認、最終使用時刻の更新と readData の getAll を別々に計時する。記録するのは固定の処理名と経過時間のみとし、キー、ヘッダー、利用者情報、本文を残さない。
