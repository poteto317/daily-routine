# デイリールーティン Android 版

Android 8.0（API 26）以降向けの Kotlin / Jetpack Compose アプリです。パッケージ名は `io.github.poteto317.dailyroutine` です。APK はローカルで管理し、指定した端末だけにインストールします。Web 版のインストールや削除は不要です。

## 記録を引き継ぐ

1. Web 版にメールアドレスとパスワードでログインし、移したい記録を ↑ でアップロードします。
2. Android 版に同じアカウントでログインします。初回は、端末に未送信の編集がなく、クラウドに記録がある場合に自動取得します。匿名アカウントを別の端末で開くことはできません。
3. 画面上部の「同期」で両方の更新日時を確認します。「最新に同期」を押すと転送方向が表示されます。両方を編集した場合は残す側を選びます。迷ったらキャンセルし、「設定」→「バックアップ」で必要な記録を書き出します。
4. アップロードはクラウド、ダウンロードはこの端末の記録を置き換えます。「同期履歴」で直近 5 件を確認できます。復元は端末の記録だけを変更します。最新の履歴を削除すると、クラウドの最新版も切り替わる場合があります。
5. Android 版でアップロードした記録は Web 版の ↓ で受け取れます。同じアカウントの端末内の記録はログアウト後も残ります。匿名でログアウトすると元の記録に戻れません。

## 画面と実装

以下のパスは [アプリのソース](app/src/main/java/io/github/poteto317/dailyroutine) からの相対パスです。メニューで非表示にした機能は「設定」で戻せます。

| 入口                                     | 主な操作                                                                                               | 実装                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------- |
| ルーティン、プリセット管理               | 曜日・祝日、まとめて編集、カテゴリ、空き時間、予定の完了・解除、並べ替え、週目標、プリセット複製・適用 | `routine/`            |
| 達成カレンダー、統計・レポート           | 当時の日別予定と完了状況、集中回数、週次・月次・カテゴリ別グラフ、最高・最低達成日と連続達成           | `insights/`           |
| ジャーナル、業務日誌、体重、食事、運動   | 日別・週別の入力と履歴、体重比較、筋トレとランニング、写真候補、種目管理                               | `logs/`               |
| 家計簿、買い物リスト                     | 収支、残額、分類、お小遣い、出費なし、レシート、購入間隔・候補比較、履歴訂正、JSON                     | `finance/`            |
| Todoリスト管理、各リスト                 | 表示、順番、分類、色、途中挿入、完了非表示、階層、切り取りと貼り付け                                   | `todo/`               |
| ポモドーロ、作業記録                     | 集中と休憩の切り替え、音、停止と再開、テンプレート、気分・メモ・集計                                   | `timers/`             |
| 天気予報、地域・電車の遅延設定           | 7 日間と時間ごとの予報、地点と路線の選択                                                               | `weather/`            |
| 同期、同期履歴管理                       | 初回取得、変更の検知、手動転送、履歴復元・削除                                                         | `sync/`               |
| 設定                                     | バージョン、テーマ、スワイプ、既定時間、表示更新間隔、メニューの表示と順番、バックアップ、プライバシー | `settings/`           |
| 通知設定                                 | 端末の許可、予約、テスト、ログ、再起動後の再予約                                                       | `notifications/`      |
| ログイン、報告・問い合わせ、API キー管理 | アカウント登録、匿名利用、報告の送信、読み取り専用・読み書きキーの発行・再発行・失効                   | `auth/`、`account/`   |
| アカウント管理、テストマトリクス         | 管理者限定のアカウント操作、検索、判定と集計                                                           | `account/`、`matrix/` |

### 端末固有の動作

- Web 版と同じ 21 項目、月別の日次履歴、履歴メタデータと `payload/main` を使います。端末固有の設定と実行中のタイマーは同期しません。記録は UID ごとにアプリ専用領域へ保存します。端末からアプリを削除すると未送信の記録も失われます。
- 日付と締め時刻は日本時間です。曜日別の予定や通知では祝日を区別します。カレンダーは日曜、週次の集計は月曜から始まります。
- 長押しで並べ替え、移動ボタンで順番を指定できます。Todo の階層を変更するときは保存順の編集画面を使います。切り取りは貼り付けの時点で確定します。
- ルーティンの通知は開始時刻の指定分後です。0 分は無効です。「通知設定」で通知を許可してください。「アラームとリマインダー」を許可しない場合、OS の判断で遅れることがあります。集中・休憩の区間が終わると次の区間の開始待ちになります。
- サーバー側の定期配信が停止中のため `FCM_ROUTINES_ENABLED` は無効です。通常の通知は端末で予約します。画像付き報告もサーバーで未公開の間は `BUG_REPORT_IMAGES_ENABLED` を無効にし、本文を送信します。列車の遅延情報は情報源の接続まで設定のみ利用できます。
- 写真の判定には通常アカウントと App Check が必要です。判定に使う画像は縮小して位置情報等を除き、確認後に既存の Cloud Functions に送ります。中止後は結果を破棄します。送信済みの場合は利用回数に含まれることがあります。
- Web 版のテストマトリクスを変更したら、リポジトリのルートで `node tools/generate-android-matrix.js` を実行します。Web と同じ内容かどうかを Jest で照合します。

## 開発と検証

リポジトリのルートから実行します。JDK 21、Android SDK 37.1、対応する Build Tools、Platform Tools を用意し、`JAVA_HOME` と `ANDROID_HOME` を設定します。Windows on Arm では Robolectric 用に x64 の JDK を `ROBOLECTRIC_JAVA_HOME` に指定できます。macOS / Linux では `./android/gradlew` を使います。

```powershell
./android/gradlew.bat -p android :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest
npm run verify
```

デバッグ用パッケージは末尾が `.debug`、アプリ名は「デイリールーティン（テスト）」です。本番の Firebase 設定は含めません。通常のテストは JVM と Robolectric で動きます。実際の Android SDK で認証、権限と同期、履歴の上限・削除、欠損を確認するテストだけは [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite/connect_firestore) の起動中に実行します。ルートの `firebase.json` と `firestore.rules` を使用し、接続先をループバックに限定します。

```powershell
firebase emulators:exec --project demo-daily-routine --only auth,firestore "./android/gradlew.bat -p android :app:testDebugUnitTest --tests *EmulatorTest --rerun"
```

実機テストは `adb devices -l` で対象を確認し、指定した端末だけで行います。次の例では、確認したシリアル番号を `$serial` に設定しておきます。端末の通知許可や文字サイズの設定を変えずに、テスト用アプリの中だけで検証します。

```powershell
adb -s $serial shell getprop ro.product.model
adb -s $serial install -r android/app/build/outputs/apk/debug/app-debug.apk
adb -s $serial install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb -s $serial shell am instrument -w io.github.poteto317.dailyroutine.debug.test/androidx.test.runner.AndroidJUnitRunner
```

## 配布版の準備と更新

1. Firebase の同じプロジェクトにパッケージ名を登録し、専用署名の SHA-1 と SHA-256 を照合します。[Firebase App Check の Play Integrity 設定](https://firebase.google.com/docs/app-check/android/play-integrity-provider) に従ってストア外配布に対応させます。既存の保護や Firestore ルールを緩めないでください。
2. 登録した Android アプリの設定ファイルを `android/app/src/release/google-services.json` にだけ置きます。署名鍵はリポジトリ外で保管します。鍵、パスワード、設定ファイル、APK は Git・Vercel・PR に添付しません。
3. 更新時は [版情報](../public/android-version.json) の `versionCode` を増やし、`versionName` も更新します。この 2 項目を Gradle と Web 版の案内で共用します。Android 版の「更新を確認」は公開中の情報とインストール済みの番号を比較します。
4. マージしたソースから配布用 APK を作ります。以下の `$keyStore` は専用鍵、`$out` はリポジトリ外の保存先です。Android SDK の Build Tools を PATH に含め、鍵のパスワードは署名ツールのプロンプトで入力します。

```powershell
./android/gradlew.bat -p android :app:assembleRelease
apksigner sign --ks $keyStore --ks-key-alias daily-routine-android --out $out android/app/build/outputs/apk/release/app-release-unsigned.apk
apksigner verify --verbose --print-certs $out
aapt dump badging $out | Select-String "^package:"
```

5. パッケージ名、署名の SHA-256 と版を照合し、一致するときだけ同じ署名で上書きします。署名が異なる場合は中断します。アンインストールやデータの消去は行いません。

```powershell
adb -s $serial install -r $out
adb -s $serial shell am start -W -n io.github.poteto317.dailyroutine/.MainActivity
adb -s $serial shell pm path io.github.poteto317.dailyroutine
```

Web 版には案内と版情報を公開します。公開後は「設定」→「Android 版の使い方」と、端末の「設定」→「更新を確認」の両方を確認します。
