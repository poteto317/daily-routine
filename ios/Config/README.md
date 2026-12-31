# iOS の認証と保存先

Xcode で `ios/DailyRoutine.xcodeproj` を開き、用途に合うスキームを選びます。構成を変更するときはリポジトリのルートで `xcodegen generate --spec ios/project.yml` を実行し、Firebase Apple SDK 13.3.0 の固定を維持してください。

## 端末で記録を試す

`DailyRoutineLocal` スキームは `Local` 構成の「ルーティン端末版」です。シミュレータでも iPhone・iPad でもログインせずに開けます。Firebase の初期化、クラウド同期、管理権限、App Attest、プッシュ通知の設定は使いません。実機への導入には Personal Team で署名します。

バンドル ID は `io.github.poteto317.dailyroutine.local` です。記録はこのアプリ専用の Application Support 内の `LocalProfiles` に保存します。同じ端末で再起動しても同じ記録を開けます。通常版との共有や移行は自動では行いません。機種変更やアプリの削除の前に、設定から記録を書き出し、アプリの外に保管してください。アプリを削除すると端末内の記録も消えます。

## 通常版の設定

`DailyRoutine` のバンドル ID は `io.github.poteto317.dailyroutine` です。実機で利用する場合に限り、次のファイルを Git 管理外の `ios/Private/` に置きます。

- `Signing.xcconfig` で署名チームの `DEVELOPMENT_TEAM` を指定します。これは端末版の実機署名にも使います。
- `GoogleService-Info.plist` は通常版の Firebase プロジェクトに登録した iOS アプリのものを使います。シミュレータと端末版には同梱しません。

通常版は App Attest の production 環境を使います。プロビジョニングと Firebase 側のチームが一致することを確認してください。設定不備時には認証を開始しません。未署名の汎用 iOS ビルドで `CODE_SIGNING_ALLOWED=NO` を明示した場合も、Firebase 設定と App Attest の値を検査します。ログイン前の「アプリの設定と保護を確認」で発行の成否だけを確認できます。トークンを出力したり、App Check の保護を解除したりする必要はありません。

## 通常版のシミュレータ試験

通常の起動では Firebase に接続しません。Debug 構成でスキームの Run に次の起動引数を指定します。検証データは通常の記録と独立した `UITestProfiles` に置きます。

- `-UITestSession` で検証用利用者の記録を開きます。この引数だけで再起動すると保存済みの記録を復元します。
- `-UITestReset` を追加した起動だけ、検証用の記録を初期化します。継続して使う場合は次の起動前に外します。
- `-UITestAdmin` を追加すると管理者向け画面を確認できます。`-UITestAnonymous` を追加すると匿名利用者として開き、管理権限は付与されません。

実際の Firebase 認証と Firestore の試験には、専用シミュレータの識別子を `IOS_SIM` に設定し、リポジトリのルートで次を実行します。認証は 127.0.0.1 の 19099 番、Firestore は 18080 番だけを使います。テストホストは通常の起動経路を実行せず、専用のテストがローカルの名前付きアプリを作成します。テストがスキップされていないことを確認してください。

```sh
firebase emulators:exec --only auth,firestore --project demo-daily-routine '
  TEST_RUNNER_FIREBASE_AUTH_EMULATOR_HOST="$FIREBASE_AUTH_EMULATOR_HOST" \
  TEST_RUNNER_FIRESTORE_EMULATOR_HOST="$FIRESTORE_EMULATOR_HOST" \
  xcodebuild test -project ios/DailyRoutine.xcodeproj -scheme DailyRoutine \
    -destination "platform=iOS Simulator,id=$IOS_SIM" -parallel-testing-enabled NO \
    -only-testing:DailyRoutineTests/AuthEmulatorTests'
```
