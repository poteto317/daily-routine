# セキュリティヘッダーとベースライン CSP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 本番 Next.js 応答にクリックジャッキング防止とベースライン CSP／関連ヘッダーを付け、他サイトからの iframe 埋め込みをブロックする（かんばん #51）。nonce／hash の script-src 厳格化は #78。

**Architecture:** ヘッダー定義を `src/lib/securityHeaders.ts` に置き、`next.config.ts` の `headers()` が `source: "/:path*"` で全件同一の配列を返す。定義値と配線の両方を Jest で固定する。

**Tech Stack:** Next.js `headers()`、TypeScript、Jest。

**設計書:** `docs/superpowers/specs/2026-12-11-security-headers-csp-design.md`

**知見:** L-1039 / L-187 / L-060（L-021 は rules 非変更のため対象外）

---

## ファイルマップ

| ファイル | 役割 |
|---|---|
| `src/lib/securityHeaders.ts`（新規） | CSP 文字列とヘッダー配列の正本 |
| `src/lib/__tests__/securityHeaders.test.ts`（新規） | R1〜R5・R7 の値完全一致と変異耐性 |
| `next.config.ts` | `headers()` で定義を `/:path*` に載せる |
| `src/lib/__tests__/nextConfigSecurityHeaders.test.ts`（新規） | R5b: import 配線・source・全件同一 |

---

### Task 1: ヘッダー定義モジュールと値テスト（TDD）

**Files:**
- Create: `src/lib/securityHeaders.ts`
- Create: `src/lib/__tests__/securityHeaders.test.ts`

- [x] **Step 1:** テストを先に書く。**被テストモジュールを正本にしない。** テストファイル内に設計「決めたこと」3・4 と同一の期待リテラル（ヘッダー名→値のマップ、および CSP 全文）を置き、実装の export と比較する。
- [x] **Step 2:** CSP 期待は閉じた一覧の全文一致（R7）。`default-src` / `base-uri` / `object-src` / `frame-ancestors` / `frame-src` / `script-src` / `style-src` / `img-src` / `font-src` / `connect-src` / `worker-src` / `form-action` をすべて含み、一覧外ディレクティブの追加や許可オリジンの拡張でも落ちるように、パースしたディレクティブ集合と各値が期待と一致することを断言する。
- [x] **Step 3:** `X-Frame-Options` / `Referrer-Policy` / `X-Content-Type-Options` / `Permissions-Policy` も期待リテラルと完全一致（R4）。
- [x] **Step 4:** `securityHeaders.ts` を実装する（`SECURITY_HEADERS: { key, value }[]`。Next の headers エントリは `{ key, value }`）。
- [x] **Step 5:** **必須の変異確認（L-187）:** 実装ファイルを一時的に次の各変異で壊し、対象テストが落ちることを確認してから元に戻す（期待リテラル側を変えての代用は不可）: キー削除、`DENY`→`SAMEORIGIN`、CSP から `default-src` 削除、`Referrer-Policy` 緩和、`X-Content-Type-Options` 削除、`geolocation=()`、`camera=(self)`。
- [x] **Step 6:** `npx jest src/lib/__tests__/securityHeaders.test.ts` を通す。

---

### Task 2: next.config 配線と配線テスト（TDD）

**Files:**
- Modify: `next.config.ts`
- Create: `src/lib/__tests__/nextConfigSecurityHeaders.test.ts`

- [x] **Step 1:** テスト: `next.config.ts` のソースを読み、`securityHeaders` からの `SECURITY_HEADERS` import があり、かつ `headers:`（または spread）に渡す式が **`SECURITY_HEADERS` 識別子そのもの**であること（未使用 import＋別リテラルでは落ちる）（L-060）。
- [x] **Step 2:** テスト: `next.config` を import し `await headers()` の戻りが `[{ source: "/:path*", headers: SECURITY_HEADERS }]` と同等（`source` 一致、`headers` が `SECURITY_HEADERS` と `toEqual`）であることを断言する（R5b）。
- [x] **Step 3:** `next.config.ts` に `async headers()` を追加し、**戻り値は `[{ source: "/:path*", headers: SECURITY_HEADERS }]`**（`SECURITY_HEADERS` 配列そのものを `headers` に載せる。配列直返しはしない）。既存の `webpack` / `reactCompiler` 等は変えない。
- [x] **Step 4:** 配線テストと Task 1 のテストを通す。
- [x] **Step 5:** `npm run typecheck`（またはプロジェクトの同等）が通ることを確認する。

---

### Task 3: 完了の確認

- [x] **Step 1:** 設計の完了条件 R1〜R5・R5b・R7 がテスト名またはコメントで追跡できることを確認する。
- [x] **Step 2:** #78 の description を取得し、設計「影響範囲一覧」の各箇条（Next インライン、WebGL、Workbox/FCM SW、data/blob/https 画像、connect-src、Auth iframe と about:blank/srcdoc 継承、geolocation）が本文に含まれるか突合する。欠けていればカード本文を更新する（L-1039）。
- [x] **Step 3:** PR の Test plan に「本番レスポンスで上記ヘッダーが付くこと」「他サイト iframe でブロックされること」を残す（実装後の `/pr-ja` で記載）。

---

## やらないこと

- nonce middleware、Report-Only、HSTS、`firebase.json` headers
- script-src から `'unsafe-inline'` / `'unsafe-eval'` を外すこと（#78）
