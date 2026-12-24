import type { IssueContent } from "./buildIssueContent";
import { truncateCodePoints } from "./issueText";
import {
  SCRUM_BOARD_DESCRIPTION_MAX_LENGTH,
  SCRUM_BOARD_INTAKE_COLUMN_NAME,
  SCRUM_BOARD_TITLE_MAX_LENGTH,
} from "./constants";
import {
  assertScrumBoardBaseUrl,
  openScrumBoardSession,
  SCRUM_BOARD_LOGOUT_TIMEOUT_MS,
} from "./scrumBoardSession";

/** ログイン・列取得・作成応答の読み込みまでに使う共通の上限 */
export const SCRUM_BOARD_TIMEOUT_MS = 30_000;

/** ログイン〜起票〜ログアウトを合わせた最大所要時間（関数のタイムアウト予算用） */
export const SCRUM_BOARD_MAX_DURATION_MS =
  SCRUM_BOARD_TIMEOUT_MS + SCRUM_BOARD_LOGOUT_TIMEOUT_MS;

/** Firestore の既存フィールドに保存する起票結果 */
export interface IssueResult {
  issueNumber: number;
  issueUrl: string;
}

interface ScrumBoardDestination {
  origin: string;
  projectId: number;
  credentials: string;
}

interface CreateScrumBoardItemParams extends ScrumBoardDestination {
  content: IssueContent;
}

interface AuthenticatedRequestOptions {
  headers: {
    Cookie: string;
    "Content-Type": string;
  };
  signal: AbortSignal;
  redirect: "error";
}

const resolveIntakeColumnId = (board: unknown): number => {
  const columns = (board as { columns?: { name: string; id: number }[] } | null)
    ?.columns;
  const intakeColumn = Array.isArray(columns)
    ? columns.find((column) => column?.name === SCRUM_BOARD_INTAKE_COLUMN_NAME)
    : undefined;
  if (
    !intakeColumn ||
    !Number.isSafeInteger(intakeColumn.id) ||
    intakeColumn.id <= 0
  ) {
    throw new Error("スクラムかんばんに有効な受付の列がありません");
  }
  return intakeColumn.id;
};

const buildItemPayload = (
  projectId: number,
  columnId: number,
  content: IssueContent,
) => ({
  projectId,
  columnId,
  title: truncateCodePoints(content.title, SCRUM_BOARD_TITLE_MAX_LENGTH),
  description: truncateCodePoints(
    content.body,
    SCRUM_BOARD_DESCRIPTION_MAX_LENGTH,
  ),
});

const parseCreatedItemResult = (
  raw: unknown,
  baseUrl: URL,
  projectId: number,
  columnId: number,
): IssueResult => {
  const item = raw as {
    number: number;
    projectId: number;
    columnId: number;
  } | null;
  if (
    !item ||
    !Number.isSafeInteger(item.number) ||
    item.number <= 0 ||
    item.projectId !== projectId ||
    item.columnId !== columnId
  ) {
    throw new Error("スクラムかんばんの起票結果を確認できません");
  }
  const itemUrl = new URL(`/items/${item.number}`, baseUrl);
  itemUrl.searchParams.set("project", String(projectId));
  return { issueNumber: item.number, issueUrl: itemUrl.href };
};

const readBoardResponse = async (
  response: Response,
  failureMessage: string,
): Promise<unknown> => {
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`${failureMessage} (status=${response.status})`);
  }
  return response.json().catch(() => null);
};

const fetchIntakeColumnId = async (
  baseUrl: URL,
  projectId: number,
  requestOptions: AuthenticatedRequestOptions,
): Promise<number> => {
  const boardUrl = new URL("/api/board", baseUrl);
  boardUrl.searchParams.set("projectId", String(projectId));
  const boardResponse = await fetch(boardUrl, requestOptions);
  const board = await readBoardResponse(
    boardResponse,
    "スクラムかんばんの列を取得できません",
  );
  return resolveIntakeColumnId(board);
};

const postScrumBoardItem = async (
  baseUrl: URL,
  projectId: number,
  columnId: number,
  content: IssueContent,
  requestOptions: AuthenticatedRequestOptions,
): Promise<IssueResult> => {
  const response = await fetch(new URL("/api/items", baseUrl), {
    ...requestOptions,
    method: "POST",
    body: JSON.stringify(buildItemPayload(projectId, columnId, content)),
  });
  const raw = await readBoardResponse(
    response,
    "スクラムかんばんに起票できません",
  );
  return parseCreatedItemResult(raw, baseUrl, projectId, columnId);
};

export const createScrumBoardItem = async ({
  origin,
  projectId,
  credentials,
  content,
}: CreateScrumBoardItemParams): Promise<IssueResult> => {
  const baseUrl = new URL(origin);
  assertScrumBoardBaseUrl(baseUrl);
  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    throw new Error("スクラムかんばんのプロジェクト ID が不正です");
  }

  const signal = AbortSignal.timeout(SCRUM_BOARD_TIMEOUT_MS);
  const session = await openScrumBoardSession({
    baseUrl,
    credentials,
    signal,
  });

  try {
    const requestOptions: AuthenticatedRequestOptions = {
      headers: {
        Cookie: session.cookie,
        "Content-Type": "application/json",
      },
      signal,
      redirect: "error",
    };
    const columnId = await fetchIntakeColumnId(
      baseUrl,
      projectId,
      requestOptions,
    );
    return await postScrumBoardItem(
      baseUrl,
      projectId,
      columnId,
      content,
      requestOptions,
    );
  } finally {
    await session.close();
  }
};
