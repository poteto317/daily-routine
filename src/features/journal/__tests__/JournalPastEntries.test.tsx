import { fireEvent, render, screen } from "@testing-library/react";
import { JournalPastEntries } from "../components/JournalPastEntries";

const makeEntry = (override?: Record<string, unknown>) => ({
  id: "entry-1",
  date: "2024-01-12",
  title: "日記タイトル",
  content: "本文テキスト",
  createdAt: "2024-01-12T10:00:00.000Z",
  updatedAt: "2024-01-12T10:00:00.000Z",
  ...override,
});

describe("JournalPastEntries", () => {
  const onEditEntry = jest.fn();
  const onDeleteEntry = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("エントリが空のとき空メッセージを表示する", () => {
    render(
      <JournalPastEntries
        entries={[]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    expect(screen.getByText("今週の記録はありません")).toBeInTheDocument();
  });

  it("エントリがあるときタイトルと本文を表示する", () => {
    render(
      <JournalPastEntries
        entries={[makeEntry()]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    expect(screen.getByText("日記タイトル")).toBeInTheDocument();
    expect(screen.getByText("本文テキスト")).toBeInTheDocument();
  });

  it("各エントリに編集ボタンと削除ボタンを表示する", () => {
    render(
      <JournalPastEntries
        entries={[makeEntry()]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    expect(screen.getByRole("button", { name: "✏️ 編集" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "🗑️ 削除" })).toBeInTheDocument();
  });

  it("編集ボタンをクリックすると onEditEntry がエントリを引数にして呼ばれる", () => {
    const entry = makeEntry();
    render(
      <JournalPastEntries
        entries={[entry]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "✏️ 編集" }));
    expect(onEditEntry).toHaveBeenCalledWith(entry);
    expect(onDeleteEntry).not.toHaveBeenCalled();
  });

  it("削除ボタンをクリックすると onDeleteEntry がエントリを引数にして呼ばれる", () => {
    const entry = makeEntry();
    render(
      <JournalPastEntries
        entries={[entry]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "🗑️ 削除" }));
    expect(onDeleteEntry).toHaveBeenCalledWith(entry);
    expect(onEditEntry).not.toHaveBeenCalled();
  });

  it("複数エントリのとき編集・削除ボタンがエントリ数分表示される", () => {
    const entries = [
      makeEntry({ id: "a", title: "1件目" }),
      makeEntry({ id: "b", title: "2件目" }),
    ];
    render(
      <JournalPastEntries
        entries={entries}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    expect(screen.getAllByRole("button", { name: "✏️ 編集" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "🗑️ 削除" })).toHaveLength(2);
  });

  it("見出しはダークモードでも明るいカードの上で読める濃い文字色を使う", () => {
    render(
      <JournalPastEntries
        entries={[]}
        onEditEntry={onEditEntry}
        onDeleteEntry={onDeleteEntry}
        today="2024-01-12"
      />,
    );

    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveClass("dark:text-gray-900");
    expect(heading).not.toHaveClass("dark:text-gray-100");
  });

  const day = (name: string) =>
    screen.getByRole("button", { name: `${name} の記録を表示` });
  const past = makeEntry({ id: "old", date: "2024-01-05", title: "前の週" });
  const renderWith = (entries: ReturnType<typeof makeEntry>[]) => (
    <JournalPastEntries
      entries={entries}
      today="2024-01-12"
      onEditEntry={onEditEntry}
      onDeleteEntry={onDeleteEntry}
    />
  );

  it("今週より前の記録はカレンダーで日を選ぶと表示する", () => {
    render(renderWith([past]));
    expect(screen.queryByText("前の週")).not.toBeInTheDocument();
    expect(day("2024年1月5日(金)")).toHaveTextContent("●");

    fireEvent.click(day("2024年1月5日(金)"));

    expect(screen.getByText("前の週")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "🗑️ 削除" }));
    expect(onDeleteEntry).toHaveBeenCalledWith(past);
  });

  it("記録の無い日と今週の日は押せない", () => {
    render(renderWith([makeEntry(), past]));

    expect(day("2024年1月4日(木)")).toBeDisabled();
    expect(day("2024年1月12日(金)")).toBeDisabled();
    expect(day("2024年1月5日(金)")).toBeEnabled();
  });

  it("今月より先へは移れず、月を移ると選択を解除する", () => {
    render(renderWith([past]));
    expect(
      screen.queryByRole("button", { name: "次の月" }),
    ).not.toBeInTheDocument();
    fireEvent.click(day("2024年1月5日(金)"));

    fireEvent.click(screen.getByRole("button", { name: "前の月" }));
    fireEvent.click(screen.getByRole("button", { name: "次の月" }));

    expect(screen.queryByText("前の週")).not.toBeInTheDocument();
  });

  it("選んだ日の記録が無くなったら一覧を出さない", () => {
    const { rerender } = render(renderWith([past]));
    fireEvent.click(day("2024年1月5日(金)"));

    rerender(renderWith([]));

    expect(screen.queryByText("前の週")).not.toBeInTheDocument();
    // 同じ日にまた記録ができても、選び直すまで出さない
    rerender(renderWith([past]));

    expect(screen.queryByText("前の週")).not.toBeInTheDocument();
    expect(day("2024年1月5日(金)")).toHaveAttribute("aria-pressed", "false");
  });
});
