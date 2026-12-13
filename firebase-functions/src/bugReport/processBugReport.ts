import {
  buildIssueContent,
  type IssueContent,
  type IssueDraft,
} from "./buildIssueContent";
import type { IssueResult } from "./createScrumBoardItem";
import {
  countReferencedImages,
  type ResolvedImage,
  type ResolveReportImagesResult,
} from "./resolveReportImages";
import {
  anonymousOwnerRejectionFields,
  type BugReportOwnerAccess,
} from "./isAnonymousBugReportOwner";
import { shouldSkipProcessing } from "./shouldSkipProcessing";
import type { ProcessableBugReport } from "./types";

export type { ProcessableBugReport };

/** 処理結果 */
export type ProcessBugReportResult = "skipped" | "issued" | "error";

export interface ProcessBugReportDeps {
  /** 処理枠と処理ロックを確保し、成功なら true を返す */
  claimProcessing: () => Promise<boolean>;
  /** Issue を作成し結果を返す */
  createIssue: (content: IssueContent) => Promise<IssueResult>;
  /** Firestore ドキュメントを更新する */
  updateReport: (fields: Record<string, unknown>) => Promise<void>;
  /** updatedAt 等に使うサーバ時刻（任意・注入） */
  now?: () => unknown;
  /**
   * 報告の持ち主が処理してよいか（必須・注入）。
   * `anonymous_not_allowed` のときは claim より前に error で終える。
   */
  checkOwnerAllowed: (uid: string) => Promise<BugReportOwnerAccess>;
  /**
   * 匿名拒否の書き込み（任意）。true なら書いた。false なら既に終端などでスキップ。
   * 省略時は updateReport をそのまま使う（単体テスト用）。
   */
  rejectAnonymousOwner?: (
    fields: Record<string, unknown>,
  ) => Promise<boolean>;
  /**
   * 添付画像の検証・取得・URL 発行を行う（任意・注入）。
   * 例外を投げても起票は続行し、参照されていた枚数分の取得失敗注記を出す。
   */
  resolveImages?: (
    report: ProcessableBugReport,
  ) => Promise<ResolveReportImagesResult>;
  /**
   * Issue のタイトルと本文を整形する（任意・注入）。
   * 失敗時は null を返す。例外を投げても従来の内容で起票する。
   */
  draftIssue?: (
    report: ProcessableBugReport,
    images: ResolvedImage[],
  ) => Promise<IssueDraft | null>;
}

/**
 * 添付画像を解決する。未指定なら空。
 * 例外時は参照されていた枚数（上限 3）を skippedCount として扱う（保険）。
 */
const safeResolveImages = async (
  report: ProcessableBugReport,
  resolveImages: ProcessBugReportDeps["resolveImages"],
): Promise<ResolveReportImagesResult> => {
  if (!resolveImages) {
    return { images: [], skippedCount: 0 };
  }
  try {
    return await resolveImages(report);
  } catch {
    return {
      images: [],
      skippedCount: countReferencedImages(report.images),
    };
  }
};

/**
 * 整形結果を取得する。未指定なら null。
 * 例外は null として扱う（保険）。通常の失敗は呼び出し側のラッパーが warn を出して null を返すため、
 * ここに来るのはラッパーが捕まえなかった想定外の例外だけで、ログは出さない。
 */
const resolveDraft = async (
  report: ProcessableBugReport,
  images: ResolvedImage[],
  draftIssue: ProcessBugReportDeps["draftIssue"],
): Promise<IssueDraft | null> => {
  if (!draftIssue) return null;
  try {
    return await draftIssue(report, images);
  } catch {
    return null;
  }
};

/**
 * 不具合報告から スクラムかんばんの受付の列にアイテムを作成し、結果を Firestore に書き戻すコアロジック。
 *
 * 実行順序:
 * 1. 冪等性チェック（shouldSkipProcessing）: 終端状態（status が "issued" / "error"）
 *    または issueNumber 既存ならスキップ。"pending" および "processing" は処理対象として
 *    通過し、ロック取得の最終判定は claimProcessing に委ねる。
 * 2. checkOwnerAllowed（任意）: 匿名相当・Auth 確認不可なら枠を消費せず
 *    status=error / errorCode=anonymous_not_allowed で終える。
 * 3. claimProcessing で処理枠とロックを取得（pending → processing、または
 *    stale な processing の再取得）。
 *    - true: ロック取得成功。処理続行。
 *    - false: 有効なロック、終端状態、または処理枠不足のためスキップ。
 *    - 例外: Cloud Functions にリトライを委ねる。
 * 4. 画像の解決（任意）: resolveImages があれば添付画像を検証・取得する。
 * 5. 整形（任意）: draftIssue があれば Issue のタイトルと本文を整形する。
 *    null または例外なら従来の内容で起票する。ロック取得後に呼ぶため、スキップや
 *    ロック取得失敗の実行では呼ばれない。
 * 6. createIssue 失敗: status="error" + errorMessage を書き戻して "error" を返す。
 * 7. issued 書き戻し失敗: issueNumber/issueUrl を含む status="error" の書き戻しを試みた
 *    上で例外を再 throw。再実行時に shouldSkipProcessing が issueNumber 既存で
 *    スキップし二重作成を防ぐ。
 */
export const processBugReport = async (
  report: ProcessableBugReport,
  deps: ProcessBugReportDeps,
): Promise<ProcessBugReportResult> => {
  if (shouldSkipProcessing(report)) {
    return "skipped";
  }

  const withTimestamp = (fields: Record<string, unknown>) =>
    deps.now ? { ...fields, updatedAt: deps.now() } : fields;

  const ownerAccess = await deps.checkOwnerAllowed(report.uid);
  if (ownerAccess === "anonymous_not_allowed") {
    const fields = withTimestamp(anonymousOwnerRejectionFields());
    const rejected = deps.rejectAnonymousOwner
      ? await deps.rejectAnonymousOwner(fields)
      : (await deps.updateReport(fields), true);
    return rejected ? "error" : "skipped";
  }

  // 外部処理へ進む前に、処理枠とロックを確保する。
  const claimed = await deps.claimProcessing();
  if (!claimed) {
    return "skipped";
  }

  const imageResult = await safeResolveImages(report, deps.resolveImages);
  const draft = await resolveDraft(report, imageResult.images, deps.draftIssue);

  // Phase 1: Issue 作成
  let issueResult!: IssueResult;
  try {
    const content = buildIssueContent(report, draft, imageResult);
    issueResult = await deps.createIssue(content);
  } catch (createError) {
    const errorMessage =
      createError instanceof Error ? createError.message : String(createError);
    await deps.updateReport(withTimestamp({ status: "error", errorMessage }));
    return "error";
  }

  // Phase 2: 成功を Firestore に書き戻す
  // 書き戻し失敗時は issueNumber/issueUrl を含めてエラー状態を記録し再実行に備える
  try {
    await deps.updateReport(
      withTimestamp({
        status: "issued",
        issueNumber: issueResult.issueNumber,
        issueUrl: issueResult.issueUrl,
      }),
    );
    return "issued";
  } catch (updateError) {
    const errorMessage =
      updateError instanceof Error ? updateError.message : String(updateError);
    try {
      await deps.updateReport(
        withTimestamp({
          status: "error",
          issueNumber: issueResult.issueNumber,
          issueUrl: issueResult.issueUrl,
          errorMessage,
        }),
      );
    } catch {
      // ベストエフォート: エラー書き戻しも失敗した場合は無視して伝播させる
    }
    throw updateError;
  }
};
