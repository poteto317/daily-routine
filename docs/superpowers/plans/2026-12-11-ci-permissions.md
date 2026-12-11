# CI permissions 明示 Implementation Plan

**Goal:** `ci.yml` の各ジョブに `contents: read` と `actions: write` を明示する（#55）。

**Architecture:** ジョブ直下（`runs-on` の前）に permissions。両ジョブとも同一（npm cache と artifact 用）。

**設計書:** `docs/superpowers/specs/2026-12-11-ci-permissions-design.md`

### Task 1

- [x] `ci` と `e2e` の両ジョブに次を追加（`runs-on` の前）:

```yaml
    permissions:
      contents: read
      actions: write
```

- [x] 差分はその追加だけ。既存ステップは変更しない
- [x] PR 上で `ci` と `e2e` の両ジョブが成功することを確認
