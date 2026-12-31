import SwiftUI

struct JournalCalendar: View {
    @Environment(\.dynamicTypeSize) private var size
    let today: String
    let marked: Set<String>
    @Binding var chosenMonth: String?
    @Binding var selected: String?

    private var current: String { String(today.prefix(7)) }
    private var month: String { min(chosenMonth ?? current, current) }
    private var markedMonths: [String] { Set(marked.map { String($0.prefix(7)) }).union([current]).sorted(by: >) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                step(-1)
                Spacer(minLength: 2)
                Menu {
                    ForEach(markedMonths, id: \.self) { item in
                        Button(LogText.month(item)) { go(to: item) }
                    }
                } label: {
                    Text(LogText.month(month)).font(.headline).fixedSize(horizontal: false, vertical: true)
                        .frame(minHeight: 44)
                }
                .accessibilityHint("記録のある月か今月を選べます")
                Spacer(minLength: 2)
                step(1)
            }
            .buttonStyle(.borderless)
            if size.isAccessibilitySize {
                let dates = marked.filter { $0.hasPrefix(month) }.sorted()
                if dates.isEmpty { Text("この月に過去の日記はありません。").foregroundStyle(DailyTheme.caption) }
                ForEach(dates, id: \.self) { day in
                    Button {
                        selected = day
                    } label: {
                        Label(LogText.day(day), systemImage: day == selected ? "checkmark.circle.fill" : "book.closed")
                            .frame(minHeight: 44)
                    }
                }
            } else {
                ViewThatFits(in: .horizontal) {
                    cells.frame(minWidth: 308)
                    ScrollView(.horizontal) { cells.frame(width: 308) }
                }
            }
        }
        .onChange(of: current) {
            if month == current { chosenMonth = nil }
        }
    }

    private var cells: some View {
        let values = LogCalendar.monthCells(month)
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(minimum: 44), spacing: 0), count: 7),
                         spacing: 0) {
            ForEach(["月", "火", "水", "木", "金", "土", "日"], id: \.self) { name in
                Text(name).font(.caption.bold()).foregroundStyle(DailyTheme.caption)
                    .frame(height: 28).accessibilityHidden(true)
            }
            ForEach(values.indices, id: \.self) { index in
                if let day = values[index] {
                    let active = marked.contains(day)
                    let chosen = day == selected
                    Button { selected = day } label: {
                        VStack(spacing: 3) {
                            Text(String(Int(day.suffix(2)) ?? 0))
                                .font(.body.weight(active ? .bold : .regular))
                            Circle().fill(active ? Color.primary : .clear).frame(width: 5, height: 5)
                        }
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .foregroundStyle(chosen ? DailyTheme.surface : active ? DailyTheme.blue : Color.secondary)
                        .background(chosen ? DailyTheme.blue : active ? DailyTheme.blue.opacity(0.1) : .clear,
                                    in: .rect(cornerRadius: 12))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(!active)
                    .accessibilityHidden(!active)
                    .accessibilityLabel("\(LogText.day(day))の日記")
                    .accessibilityAddTraits(chosen ? .isSelected : [])
                    .accessibilityIdentifier("journal.day.\(day)")
                } else {
                    Color.clear.frame(height: 44).accessibilityHidden(true)
                }
            }
        }
    }

    private func step(_ amount: Int) -> some View {
        let next = LogCalendar.shiftMonth(month, by: amount)
        return Button {
            if let next { go(to: next) }
        } label: {
            Image(systemName: amount < 0 ? "chevron.left" : "chevron.right")
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .disabled(next == nil || (amount > 0 && month >= current))
        .accessibilityLabel(amount < 0 ? "前の月" : "次の月")
    }

    private func go(to month: String) {
        guard month <= current else { return }
        chosenMonth = month == current ? nil : month
        selected = nil
    }
}
