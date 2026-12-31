# iPhone・iPad 版デイリールーティン

iOS / iPadOS 17 以上に対応した SwiftUI アプリです。日付と集計には日本時間を使います。アプリを開くと「ルーティン」が表示されます。iPhone や幅の狭いウィンドウでは左上の「メニュー」、広い iPad では左側の一覧から移動できます。画面内のリンクからは標準の戻る操作で元の画面に戻れます。

| スキーム | 用途 | バンドル ID |
| --- | --- | --- |
| `DailyRoutineLocal` | 無料の Personal Team で端末内に記録する | `io.github.poteto317.dailyroutine.local` |
| `DailyRoutine` | 登録済みアカウントで Web・Android と同期する | `io.github.poteto317.dailyroutine` |

2 つのアプリの記録は独立しています。移行には「設定」→「バックアップ」を使います。

## 端末版をインストールする

1. Mac にリポジトリを取得し、Xcode で `ios/DailyRoutine.xcodeproj` を開きます。開発環境は Xcode 27.3 です。初回は Swift Package Manager が Firebase Apple SDK 13.3.0 を含む依存パッケージを取得するため、Mac のネットワーク接続が必要です。
2. Xcode の Settings → Accounts で Apple Account を追加します。プロジェクトの `DailyRoutine` ターゲットで Local 構成の署名を自動管理にし、Team に自分の Personal Team を選びます。共有プロジェクトにチーム情報を保存しない方法は[署名の設定](Config/README.md)を参照してください。
3. 自分の iPhone または iPad を Mac と接続してロックを解除し、信頼を求められたら接続先を確認します。端末の「設定」→「プライバシーとセキュリティ」→「デベロッパモード」を有効にし、再起動後に確認します。項目が見つからない場合は Xcode と端末のペアリングを先に完了します。
4. Xcode で **DailyRoutineLocal** スキーム、Run の **Local** 構成、実行先に接続した端末を選びます。上表の端末版 ID を確認して Product → Run を実行します。端末で開発元の信頼が必要と表示されたら「設定」→「一般」→「VPN とデバイス管理」で自分の開発元だけを確認します。
5. 端末の「ルーティン端末版」を開き、ログインなしでルーティンが表示されることを確認します。予定を追加してアプリを終了し、再度開いて同じ記録が残ることを確認できます。シミュレータで試す場合は手順 1 の後、手順 4 の実行先を iPhone または iPad のシミュレータにします。実機の署名やデベロッパモードは不要です。

**署名の更新と記録の保護**　[Apple の Personal Team の制限](https://developer.apple.com/help/account/basics/about-your-developer-account/)により、プロビジョニングプロファイルは 7 日で期限が切れます。期限前にバックアップし、期限切れで開けなくなった場合も、アプリを削除せず、同じ端末・チーム・バンドル ID で手順 4 を再実行します。署名や ID の不一致で置き換えられない場合は削除を中止し、前回の設定を確認してください。

端末版にはビルド時に同じ SDK の構成物が含まれます。Firebase の設定ファイルの同梱、初期化、通信、App Attest、APNs 登録は行いません。同期、AI への写真送信、報告の送信、API キー、管理者操作、FCM 配信は利用できません。予定、運動、購入、支出などは手入力・編集できます。ローカル通知は「設定」→「通知設定」で許可します。初期状態では起動時に天気や更新を取得しません。天気の地域を指定して予報を取得する場合や「更新を確認」を選んだ場合には外部通信が発生します。

### JSON で記録を移す

1. 「設定」→「バックアップ」→「書き出し」で対象を選び、「JSON を保存」を押します。ファイルは暗号化されません。アプリの外の安全な場所に保管します。アプリを削除すると端末内の記録が消えます。
2. 復元前に移行先の記録も書き出しておきます。「取り込み」で分類を選んでファイルを開き、確認画面で対象を確認します。選択した範囲のうち、ファイルにある項目を空の一覧も含めて置き換えます。
3. 記録の移行には設定のバックアップを使います。家計簿の月単位の書き出しは保存用です。認証情報、計測中のタイマー、通知設定・履歴、テストマトリクスの判定などの端末限定情報は移りません。

## 通常版をインストールする

1. 同じプロジェクトを開き、**DailyRoutine** スキームを選びます。通常版のバンドル ID を所有し App Attest に対応するチームとプロビジョニングが必要です。無料の Personal Team の場合は上の端末版を使います。
2. 既存 Firebase プロジェクトに登録した iOS アプリの設定ファイルを `ios/Private/GoogleService-Info.plist` に置き、`ios/Private/Signing.xcconfig` の `DEVELOPMENT_TEAM` に対応するチームを指定します。実機 ID、設定ファイル、証明書、トークンは Git・ログ・公開用ファイルに含めません。
3. [Firebase App Check の App Attest 設定](https://firebase.google.com/docs/app-check/ios/app-attest-provider)とチーム、バンドル ID、署名の App Attest 環境（production）を照合します。端末の接続とデベロッパモードは端末版と同様です。実行先に対象の実機を選んで Run し、ログイン前の「アプリの設定と保護を確認」で発行結果を確認します。設定に問題があれば保護を維持したまま登録・署名を見直します。
4. メールとパスワードでログインまたは新規登録します。匿名利用の場合はログアウトすると元の匿名アカウントに戻れません。初回に端末が未編集ならクラウドの記録を受信します。手動同期は画面上部の雲のボタン、または「設定」で方向を指定します。競合時は内容と方向を確認し、判断できない場合はキャンセルして両方の記録を保ちます。

複数のウィンドウを開いても、同期処理と変更の監視はログインごとに共有します。同期の確認ダイアログは操作を始めたウィンドウに表示されます。別のウィンドウで入力中の Todo リストが削除された場合は、必要な入力をコピーしてから「入力を閉じる」を選びます。

通知は通常、端末で直近の予定から予約します。サーバーの定期配信は停止中です。通知の拒否や失敗は「設定」→「通知設定」で確認できます。同期エラーは「設定」から再接続できます。APNs とサーバー配信を再開する構成の条件は[通知の設定](Config/README.md#予定とポモドーロの通知)を参照してください。

## 画面と試験の対応

[Web の画面 ID](../src/types/pageType.ts) と端末の下層画面を次の操作で開けます。機能を非表示にしても記録は残ります。メニューの並び順、テーマ、予定の左スワイプは「設定」で変更します。時間の設定で表示の自動更新を 0 分にしても、復帰時と日本時間の午前 0 時には再計算します。

| 操作 | 画面 ID | 主な試験 |
| --- | --- | --- |
| 起動、ルーティンの追加・進捗、プリセット管理 | `home`, `preset` | RoutineTests, ShellTests |
| 達成カレンダー、統計・レポート | `calendar`, `statistics` | InsightTests |
| ジャーナル、業務日誌、体重、食事、運動、設定の「運動の種目」 | `journal`, `weekly-log`, `weight-tracker`, `meal`, `workout-tracker`, `exercises` | LogTests, MediaTests |
| ポモドーロ、作業の計測と履歴 | `pomodoro`, `worktracker` | TimerTests |
| Todo リスト管理、個別リスト、カテゴリ管理 | `todo-lists`, `todo-list-management`, `todo-list-<id>`, `todo-category-management` | TodoTests |
| 買い物で「買った」を選び、金額を保存して家計簿の支出を確認 | `shopping-list`, `budget` | ShoppingTests, BudgetTests |
| 家計簿の月次サマリー、お小遣い設定、カテゴリ管理 | `budget-summary`, `budget-allowance-settings`, `budget-category-management` | BudgetTests |
| 天気予報、設定の「天気の地域」「電車の遅延設定」 | `weather`, `location`, `train` | WeatherTests |
| 設定、バックアップ、通知設定 | `settings`, `notifications` | SettingsTests, NotificationTests |
| 同期履歴、設定の API キー管理、報告・問い合わせ | `sync-management`, `api-key`, `bug-report` | SyncTests, AccountTests |
| 管理者のアカウント管理、テストマトリクス | `account-admin`, `test-matrix` | AuthTests, AccountTests, SettingsTests |

購入金額が未入力または 0 円の場合は支出への反映を保留します。「購入履歴」で対象の品目を開き「金額・店を訂正」で金額を保存できます。実際の電車遅延情報は未接続です。版の確認は配布先の `ios-version.json` が未公開の場合、確認不能と表示します。

## 検証方法

リポジトリ直下で実行します。プロジェクトは生成済みです。設定を変更する場合のみ XcodeGen 2.48.0 で `xcodegen generate --spec ios/project.yml` を実行します。

### iPhone と iPad のシミュレータ

専用のシミュレータを用意し、`xcrun simctl list devices available` から対象の識別子を選び、環境変数 `IOS_SIM` に設定します。iPhone と iPad をそれぞれ指定して実行します。

```sh
xcodebuild test -project ios/DailyRoutine.xcodeproj -scheme DailyRoutine \
  -destination "platform=iOS Simulator,id=$IOS_SIM" -parallel-testing-enabled NO \
  -only-testing:DailyRoutineTests/ShellTests -only-testing:DailyRoutineUITests/DailyRoutineUITests

xcodebuild test -project ios/DailyRoutine.xcodeproj -scheme DailyRoutineLocal \
  -destination "platform=iOS Simulator,id=$IOS_SIM" -parallel-testing-enabled NO \
  -only-testing:DailyRoutineUITests/DailyRoutineUITests
```

通常版 Debug の UI 試験は `-UITestSession` で隔離した記録を開き、`-UITestReset` でその試験用記録を初期化します。通常のシミュレータ起動でログイン不可になるのは仕様です。端末版の UI 試験は端末版の保存先を使用し、起動と設定の確認に限定します。すべてのテストは通常版で `-only-testing` の指定を外して実行できます。

通常版 Debug のシミュレータで、上記の試験用引数を両方指定した一般利用者のセッションに限り、次の再現用引数を追加できます。

- `-UITestRecovery` は初回同期で通信の時間切れ、通知の許可で拒否を返します。「再接続して確認」で同期履歴を読み込み、「予約を更新」で許可の変更を反映します。「通知テスト」は初回予約だけが失敗します。外部通信と端末への通知はありません。
- `-UITestMidnight` は更新間隔を 0 分にして、2026 年 12 月 31 日の日本時間 23 時 59 分 48 秒から開始します。ホームの表示が元日の予定と進捗に切り替わります。

### Firebase エミュレータ

Firebase CLI と Java 21 を用意し、専用シミュレータを指定します。Auth と Firestore の接続先を Xcode のテストプロセスへ明示的に渡します。

```sh
firebase emulators:exec --only auth,firestore --project demo-daily-routine '
  export TEST_RUNNER_FIREBASE_AUTH_EMULATOR_HOST="$FIREBASE_AUTH_EMULATOR_HOST"
  export TEST_RUNNER_FIRESTORE_EMULATOR_HOST="$FIRESTORE_EMULATOR_HOST"
  xcodebuild test -project ios/DailyRoutine.xcodeproj -scheme DailyRoutine \
    -destination "platform=iOS Simulator,id=$IOS_SIM" -parallel-testing-enabled NO \
    -only-testing:DailyRoutineTests/AuthEmulatorTests -only-testing:DailyRoutineTests/SyncEmulatorTests'
```

ローカル接続先の指定がない場合、エミュレータ試験はスキップされます。成功と判定する前に、両クラスの実行数が 1 件以上で失敗・スキップがないことを確認します。シミュレータ試験とエミュレータ試験では実機の署名、App Attest の発行、実機の通知配信、実カメラ、外部サービスとの通信を検証できません。これらは実機と対応する設定がある場合に個別に確認します。
