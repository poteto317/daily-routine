# Firebase App Check（写真の読み取り、不具合報告、Auth）

公式 Web アプリ以外からの写真解析や不具合報告の直接呼び出しと、Identity Toolkit の乱用を抑えるための運用手順です。アプリの初期化とルールはリポジトリに入っています。コンソールの強制は、この手順の順で人が行います。

## reCAPTCHA Enterprise のサイト登録

1. Firebase と同じプロジェクトに [Web 用のスコアベースのキー](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)を作成し、許可ドメインに本番のホストを指定します。
2. Firebase コンソールの App Check で対象 Web アプリに reCAPTCHA Enterprise の公開サイトキーを登録します。
3. Vercel の本番環境に `NEXT_PUBLIC_FIREBASE_APPCHECK_ENTERPRISE_SITE_KEY` を設定し、フロントエンドをビルドし直します。ローカルでは必要な場合だけ `.env.local` に入れ、下記のデバッグトークンを使います。
4. 本番の `NEXT_PUBLIC_FIREBASE_API_KEY` に [API の制限](https://firebase.google.com/docs/projects/api-keys)がある場合は、既存の API と参照元を維持したまま Firebase App Check API（`firebaseappcheck.googleapis.com`）を許可します。Firebase が自動作成したキーと配信中のキーが異なる場合があります。
5. 初回表示と Service Worker が制御する再読み込み後の両方で、ブラウザーのネットワークパネルで `exchangeRecaptchaEnterpriseToken` が HTTP 200 になることを確認します。キャッシュ済みの有効なトークンがあると通信が発生しないため、検証用のブラウザーで新しいトークンの取得時に確認します。トークンやリクエスト本文は記録しません。

文書用の CSP は [reCAPTCHA の接続先](https://developers.google.com/recaptcha/docs/faq)を許可しています。外部のスクリプトやスタイルを Service Worker のキャッシュ対象に含めると、ワーカーの CSP で取得が止まることがあります。レシート関数の App Check は関数単位で必須です。Auth や Firestore 全体の強制設定を変える必要はありません。

## 既存の reCAPTCHA v3 を使う場合

1. Google reCAPTCHA 管理画面で reCAPTCHA v3 のサイトを作ります。
2. 許可ドメインに、本番のホストと、ローカル確認用の `localhost` を入れます。
3. Firebase コンソールの App Check で、この Web アプリに reCAPTCHA v3 のサイトキーを登録します。
4. サイトキーを `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` に入れます。`.env.local` と、本番の Vercel 環境変数の両方です。サイトキーは公開値です。デバッグトークン用の環境変数は使いません。

両方を設定すると Enterprise が優先されます。両方とも未設定、空、または見本の `your-` で始まる値のままでは App Check は初期化されません。レシートの読み取り、不具合報告、運動記録の写真からの種目判定は使えませんが、ログインと同期は止まりません。

## デバッグトークン

ローカルで reCAPTCHA を通さず確認するときだけ使います。トークンの値は、この文書にもリポジトリにも書きません。

1. アプリを開く前に、ブラウザの開発者ツールのコンソールで、次を実行します。`<登録した値>` は、あとでコンソールへ登録する値です。

```js
globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = "<登録した値>";
```

2. 値をまだ決めていないときは、何も入れずにアプリを開きます。ホストが `localhost` / `127.0.0.1` / `::1` / `[::1]` のときだけ、アプリは未設定のフラグを有効にし、Firebase SDK がデバッグトークンをコンソールへ出します。IPv6 の URL では `location.hostname` が `[::1]` になります。
3. 出た値を Firebase コンソールの App Check のデバッグトークンに登録します。
4. 本番ホストでは、アプリはこの自動設定をしません。開発者が入れた値も、アプリは読みません。

## 本番で強制する順序

順序を入れ替えると、旧クライアントのログインまたは報告が拒否されます。

1. サイトキーを入れたクライアントを公開します。
2. App Check のメトリクスで、有効なリクエストが増えていることを確認します。
3. Authentication の App Check 強制をオンにします。
4. Cloud Firestore の App Check 強制をオンにします。強制はデータベース全体に効きます。ルールの `request.app` は `bugReports` だけですが、コンソール強制のあとは、公式アプリ以外からの Firestore 要求もトークン無しでは通りません。
5. `request.app` を含む `firestore.rules` を出します。

```sh
firebase deploy --only firestore:rules --project <対象プロジェクトID>
```

画像付き報告の callable（`submitBugReportWithImages`）は、Storage 整備までエクスポートしていません。再開してデプロイするときは、ソースの `enforceAppCheck: true` を外しません。

## ルールを先に出さない理由

`bugReports` の create と read は `request.app != null` を要求します。クライアント公開より先にこのルールを出すと、App Check トークンを付けない旧クライアントの報告が拒否されます。Authentication の強制をクライアント公開より先にすると、ログインが拒否されます。
