import { SCRUM_BOARD_TITLE_MAX_LENGTH } from "./constants";
import { sanitizeMention, truncateCodePoints } from "./issueText";

const TITLE_SNIPPET_LENGTH = 50;
const TITLE_PREFIX = "[アプリからの報告]";

/** 改行を含む連続した空白を 1 つにまとめ、前後の空白を除く */
const collapseSpaces = (text: string): string =>
  text.replace(/\s+/g, " ").trim();

/**
 * タイトル先頭の前置（と続く空白）。入力タイトル・説明・Claude の整形結果に含まれる場合に
 * 二重にしないため取り除く（全角括弧の表記も対象）
 */
const LEADING_TITLE_PREFIX_PATTERN =
  /^(?:[[［【](?:アプリからの報告|不具合報告)[\]］】]\s*)+/;

/**
 * タイトル先頭に連続する前置（[アプリからの報告]・全角括弧の表記を含む）と続く空白を取り除く。途中の前置は残す。
 * 前置だけのタイトルは空文字列になる。
 */
export const stripTitlePrefix = (title: string): string =>
  title.replace(LEADING_TITLE_PREFIX_PATTERN, "");

const normalizeTitle = (text: string) => stripTitlePrefix(collapseSpaces(text));

/** 外部由来の印を必ず付け、@ を無害化してから上限に切り詰める（無害化で文字数が増えるため、切り詰めは最後） */
const toPrefixedTitle = (text: string): string =>
  truncateCodePoints(
    sanitizeMention(text ? `${TITLE_PREFIX} ${text}` : TITLE_PREFIX),
    SCRUM_BOARD_TITLE_MAX_LENGTH,
  );

/** 説明から補うのはユーザー入力のタイトルが空の場合だけ。 */
export const formatIssueTitle = (
  title: string,
  fallbackDescription = "",
): string =>
  toPrefixedTitle(
    normalizeTitle(title) ||
      truncateCodePoints(
        normalizeTitle(fallbackDescription),
        TITLE_SNIPPET_LENGTH,
      ),
  );
