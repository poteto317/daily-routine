# カード96 API キー所有者の確認

[設計](../specs/2026-12-19-api-key-account-design.md) に従い、Firebase Admin SDK と Jest を使用する。L-1710、L-7721 を適用する。

- [x] `firebase-functions/src/agentApi/__tests__/agentApi.test.ts` で getAuth を差し替える。期限内の GET、停止後の不正な POST、削除、障害、期限切れを実際の登録ハンドラで確認する。401、503、照会回数、利用時刻・書き込み枠・データに副作用がないことを検証し、実装前に失敗を確認する。
- [x] 同じディレクトリの apiKeyLookup.test.ts、firestoreDeps.test.ts、endToEnd.test.ts は有効な利用者を返すモックで隔離する。apiKeyLookup.ts の期限確認直後に accountStatus.ts の `isAccountActive(uid: string): Promise<boolean>` を呼ぶ。削除と停止は false、その他の照会例外は詳細を伏せた ApiError(503) とする。
- [x] npm test -- --runInBand firebase-functions/src/agentApi、全 Jest、lint、typecheck、typecheck:functions、ルートと Functions の build で確認する。本番処理とテストをまとめ、文書は別コミットにする。
