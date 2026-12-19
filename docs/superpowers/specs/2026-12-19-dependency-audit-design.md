# カード95 依存の警告を減らす

GitHub の警告件数とは別に、Node 24.15.0、npm 11.12.1 の開発依存込みの npm audit を基準とする。開始時はルート4件、Functions 7件。両方の警告を減らし、対象パッケージの警告をなくす。

## 決めたこと

- 単独で main に入れる前にまとめて検証できるよう、Dependabot #36、#41、#42、#43、#50 のロック差分を作業ブランチに取り込む。#36 が扱わない glob 配下の minimatch とルートの cross-spawn も修正版に揃える。
- Functions で未使用の ESLint 関連5依存と .eslintrc.js を削除する。実行内容のない lint と firebase.json の対応する predeploy 呼び出しを一緒に外し、ビルドとルートの lint は維持する。
- L-1599、L-1830 に従い origin/main との依存差分、両方の npm ci と audit、本番依存の audit、ルート検証と Functions ビルドで確認する。Actions は無効のままとし、アプリの動作は変更しない。
