# Firebase App Check（不具合報告と Auth）

公式 Web アプリ以外からの不具合報告の直叩きと、Identity Toolkit の乱用を抑えるための運用手順です。アプリの初期化とルールはリポジトリに入っています。コンソールの強制は、この手順の順で人が行います。

## サイト登録

1. Google reCAPTCHA 管理画面で reCAPTCHA v3 のサイトを作ります。
2. 許可ドメインに、本番のホストと、ローカル確認用の `localhost` を入れます。
3. Firebase コンソールの App Check で、この Web アプリに reCAPTCHA v3 のサイトキーを登録します。
4. サイトキーを `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` に入れます。`.env.local` と、本番の Vercel 環境変数の両方です。サイトキーは公開値です。デバッグトークン用の環境変数は使いません。

サイトキーが空、または見本の `your-` で始まる値のまま Firebase を使うと、アプリは App Check を初期化しません。このとき不具合報告と、運動記録の写真からの種目判定が使えませんが、ログインと同期は止まりません。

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
