# swe-worker 削除 Implementation Plan

**Goal:** 未参照の `public/swe-worker-*.js` を削除し gitignore する（#56）。

**設計書:** `docs/superpowers/specs/2026-12-11-remove-swe-worker-design.md`

### Task 1

- [x] `git rm public/swe-worker-5c72df51bb1f6ee0.js`（または `public/swe-worker-*.js`）
- [x] `.gitignore` に `public/swe-worker-*.js` を追加（`worker-*.js` では足りない）
- [x] `git ls-files 'public/swe-worker-*'` が空
- [x] `git check-ignore -v -- public/swe-worker-5c72df51bb1f6ee0.js` が新行を示す
- [x] `npm run build` のあと、上記 2 コマンドを再確認
