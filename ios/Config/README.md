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

## 予定とポモドーロの通知

通常版と端末版はどちらも、端末内で日本時間の通知を予約します。「通知設定」で許可または通知テストを選ぶまで、許可を要求しません。開始からの分数が 0 または未設定の予定は通知しません。予約は他機能と合わせて 64 件までです。稼働中のポモドーロに 1 件を確保し、残りは直近の予定から予約します。長くアプリを開かないと予約分を使い切るため、アプリの復帰時や予定の編集時に補います。通知ログは端末内の利用者ごとに 20 件まで保持します。

### サーバー配信を再開する場合

現行のサーバーではルーティン通知の定期配信を停止しています。通常のビルドにプッシュ通知権限は不要です。端末版とシミュレータでは、次の指定を行っても Firebase の通知機能を使いません。

通常版に限り、サーバーの定期配信の再開と、Apple の Push Notifications 権限、プロビジョニング、Firebase の APNs 設定をすべて確認した後で、署名設定に次の 3 項目を指定します。

- `DAILY_ROUTINE_PUSH_SUFFIX = Push` で `Config/DailyRoutinePush.entitlements` を選択します。App Attest は既定の production のままです。
- `DAILY_ROUTINE_APNS_ENVIRONMENT` にプロビジョニングに合う `development` または `production` を指定します。
- `DAILY_ROUTINE_SERVER_DELIVERY = YES` で通知設定に配信方法の選択肢を表示します。

認証済みの通常アカウントでサーバー配信を選んだ場合に、APNs へ登録し、既存の `syncRoutines` が受け取る FCM 登録トークンを要求します。自動初期化、アプリデリゲートの自動置換、Installation ID による配信は無効のままにします。予定名とメモは送信しません。配信停止の応答を確認できない場合は二重配信を防ぐため端末予約を保留します。通信状態を確認し、もう一度「端末で予約」を選んでください。通知テストとポモドーロは引き続き端末内で動作します。
