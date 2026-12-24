import { SCRUM_BOARD_DESCRIPTION_MAX_LENGTH } from "./constants";
import { REPORT_IMAGE_URL_TTL_MINUTES } from "./imageFormats";
import { sanitizeMention, truncateCodePoints } from "./issueText";
import { formatIssueTitle } from "./issueTitle";

export { sanitizeMention, ZERO_WIDTH_SPACE } from "./issueText";
export { stripTitlePrefix } from "./issueTitle";

/**
 * かんばんアイテムの本文整形に必要な不具合報告データ（firebase 非依存の構造型）。
 * Firestore ドキュメントの一部フィールドを構造的に受け取る。
 */
export interface BugReportContentSource {
  uid: string;
  title?: string;
  description: string;
  stepsToReproduce?: string;
  images?: unknown;
  meta?: {
    appVersion: string;
    userAgent: string;
    url: string;
    locale: string;
    timezone: string;
    createdAtClient: string;
  };
}

/** Issue 本文に埋め込むスクリーンショット節の情報 */
export interface IssueImageSection {
  readonly images: ReadonlyArray<{ readonly url: string }>;
  readonly skippedCount: number;
}

/** かんばんアイテム作成に渡す内容 */
export interface IssueContent {
  title: string;
  body: string;
}

/** Claude が整形した Issue のタイトルと本文 */
export interface IssueDraft {
  title: string;
  body: string;
}

/** 添付画像と環境情報のための余裕を残す */
const DRAFT_BODY_MAX_LENGTH = 5_000;
const FOOTER_NOTE =
  "> このアイテムはアプリの「報告・問い合わせ」から自動生成されました。";
const DRAFT_FOOTER_NOTE =
  "> このアイテムはアプリの「報告・問い合わせ」から自動生成され、Claude で整形されました。";

export const buildIssueTitle = (report: BugReportContentSource): string =>
  formatIssueTitle(report.title ?? "", report.description);

/**
 * スクリーンショット節の行を組み立てる（末尾に空行を含む）。
 * 埋め込む画像も飛ばされた画像も無ければ空配列を返す。
 */
const buildScreenshotLines = (imageSection?: IssueImageSection): string[] => {
  if (!imageSection) {
    return [];
  }
  const { images, skippedCount } = imageSection;
  if (images.length === 0 && skippedCount <= 0) {
    return [];
  }

  const lines: string[] = ["## スクリーンショット", ""];
  if (images.length > 0) {
    lines.push(
      `添付リンクは発行から ${REPORT_IMAGE_URL_TTL_MINUTES} 分で失効します。`,
      "",
    );
  }
  images.forEach((img, index) => {
    lines.push(
      `[スクリーンショット ${index + 1}](${sanitizeMention(img.url)})`,
      "",
    );
  });
  if (skippedCount > 0) {
    lines.push(
      `（添付された画像 ${skippedCount} 枚を取得できなかったため掲載していません）`,
      "",
    );
  }
  return lines;
};

/**
 * Issue 本文を Markdown で生成する（不具合内容・再現手順・スクリーンショット・環境情報）。
 */
export const buildIssueBody = (
  report: BugReportContentSource,
  imageSection?: IssueImageSection,
): string => {
  const lines: string[] = [];

  lines.push(
    "## 報告・問い合わせの内容",
    "",
    sanitizeMention(report.description.trim()) || "(記載なし)",
    "",
  );

  const steps = sanitizeMention((report.stepsToReproduce ?? "").trim());
  if (steps.length > 0) {
    lines.push("## 再現手順", "", steps, "");
  }

  return appendIssueDetails(
    lines.join("\n"),
    report,
    FOOTER_NOTE,
    imageSection,
  );
};

/**
 * 本文末尾の環境情報・報告者 uid・注記の行を組み立てる（従来・整形の両方で共通）。
 */
const buildEnvironmentLines = (
  report: BugReportContentSource,
  footerNote: string,
): string[] => {
  const lines: string[] = ["## 環境情報", ""];
  const meta = report.meta;
  if (meta) {
    lines.push(
      `- アプリバージョン: ${sanitizeMention(meta.appVersion)}`,
      `- URL: ${sanitizeMention(meta.url)}`,
      `- ロケール: ${sanitizeMention(meta.locale)}`,
      `- タイムゾーン: ${sanitizeMention(meta.timezone)}`,
      `- User-Agent: ${sanitizeMention(meta.userAgent)}`,
      `- 報告日時(クライアント): ${sanitizeMention(meta.createdAtClient)}`,
    );
  } else {
    lines.push("(メタ情報なし)");
  }

  lines.push("", `> 報告者 uid: ${sanitizeMention(report.uid)}`, footerNote);
  return lines;
};

/**
 * Claude が整形した本文にスクリーンショット節・環境情報・整形の注記を付けて Issue 本文を作る。
 * 元の説明文・再現手順は draft の本文に置き換わるため含めない。
 */
const buildDraftIssueBody = (
  report: BugReportContentSource,
  draft: IssueDraft,
  imageSection?: IssueImageSection,
): string =>
  appendIssueDetails(
    truncateCodePoints(
      sanitizeMention(draft.body.trim()),
      DRAFT_BODY_MAX_LENGTH,
    ),
    report,
    DRAFT_FOOTER_NOTE,
    imageSection,
  );

/** 添付リンクや環境情報の分を確保し、報告本文を残りの文字数に収める */
const appendIssueDetails = (
  body: string,
  report: BugReportContentSource,
  footerNote: string,
  imageSection?: IssueImageSection,
): string => {
  const details = [
    "",
    "",
    ...buildScreenshotLines(imageSection),
    ...buildEnvironmentLines(report, footerNote),
  ].join("\n");
  const remaining =
    SCRUM_BOARD_DESCRIPTION_MAX_LENGTH - Array.from(details).length;
  return truncateCodePoints(body, Math.max(0, remaining)).trimEnd() + details;
};

/**
 * 不具合報告から Issue 作成用の内容（タイトル・本文）を組み立てる。
 * Claude の整形結果（draft）があればタイトルと本文の前半に使い、無ければ従来どおり
 * 報告内容から組み立てる。
 */
export const buildIssueContent = (
  report: BugReportContentSource,
  draft?: IssueDraft | null,
  imageSection?: IssueImageSection,
): IssueContent => ({
  title: draft ? formatIssueTitle(draft.title) : buildIssueTitle(report),
  body: draft
    ? buildDraftIssueBody(report, draft, imageSection)
    : buildIssueBody(report, imageSection),
});
