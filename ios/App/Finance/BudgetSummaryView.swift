import SwiftUI

struct BudgetSummaryView: View {
    @Environment(DailyStore.self) private var store
    @State private var pickedMonth: String?

    init(initialMonth: String? = nil) {
        _pickedMonth = State(initialValue: initialMonth)
    }

    var body: some View {
        let month = pickedMonth ?? String(store.today.prefix(7))
        DailyPage("月次サマリー", systemImage: "chart.bar.fill", tint: DailyTheme.teal) {
            BudgetMonthControl(pickedMonth: $pickedMonth, today: store.today)
            if let report = try? BudgetMonth(store.data, month: month, today: store.today) {
                BudgetBalance(report: report)
                DailySection("日割りの予算", systemImage: "calendar") {
                    BudgetLine(label: "1 日あたりの予算", amount: report.dailyBudget, daily: true)
                    Text("月の予算を、その月の日数で割った金額です。")
                        .font(.callout).foregroundStyle(DailyTheme.caption)
                }
                AllowanceBreakdown(allowance: report.budget)
                NavigationLink { BudgetSettings() } label: {
                    Label("収入・固定費・変動費を編集", systemImage: "pencil")
                }
                .buttonStyle(.bordered).controlSize(.large)
                BudgetMonthlyExport(report: report)
            } else {
                BudgetUnavailable()
            }
        }
    }
}

struct BudgetBalance: View {
    let report: BudgetMonth
    private var over: Bool { report.remaining < 0 }
    private var accent: Color { over ? DailyTheme.warm : DailyTheme.teal }

    var body: some View {
        DailySection(over ? "予算オーバー" : "月の残り", systemImage: over ? "exclamationmark.circle" : "yensign.circle",
                     tint: accent) {
            Text(BudgetMoney.yen(report.remaining))
                .font(.largeTitle.bold()).foregroundStyle(accent)
                .minimumScaleFactor(0.7)
                .accessibilityIdentifier("budget.remaining")
            if report.budget.allowance > 0 {
                let rate = NSDecimalNumber(decimal: report.totalExpense / report.budget.allowance).doubleValue
                ProgressView(value: min(1, max(0, rate)))
                    .tint(accent)
                    .accessibilityLabel("予算の使用率")
                    .accessibilityValue(rate.formatted(.percent.precision(.fractionLength(0))))
            }
            BudgetLine(label: "月の予算", amount: report.budget.allowance)
            BudgetLine(label: "使った金額（\(report.expenses.count)件）", amount: report.totalExpense)
            if report.isCurrentMonth {
                Divider()
                BudgetLine(label: "今日の支出", amount: report.todayExpense)
                BudgetLine(label: "1 日あたり使える金額", amount: max(0, report.dailyRemainingBudget), daily: true)
                    .foregroundStyle(DailyTheme.teal).fontWeight(.semibold)
                Text("今月の残額を、今日と支出が未入力の日（未来の日を含む）で割ります。対象は計 \(report.unenteredDays) 日です。")
                    .font(.callout).foregroundStyle(DailyTheme.caption)
            }
        }
    }
}

struct BudgetMonthControl: View {
    @Binding var pickedMonth: String?
    let today: String
    private var current: String { String(today.prefix(7)) }
    private var month: String { pickedMonth ?? current }

    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            arrow(-1, title: "前月", icon: "chevron.left")
            Spacer(minLength: 0)
            VStack(spacing: 0) {
                Text("\(String(month.prefix(4)))年 \(Int(month.suffix(2)) ?? 0)月")
                    .font(.title2.bold()).accessibilityAddTraits(.isHeader)
                if month != current {
                    Button("今月に戻る") { pickedMonth = nil }.frame(minHeight: 44)
                }
            }
            .multilineTextAlignment(.center)
            Spacer(minLength: 0)
            arrow(1, title: "次月", icon: "chevron.right")
        }
    }

    private func arrow(_ delta: Int, title: String, icon: String) -> some View {
        let next = BudgetMonth.shift(month, by: delta)
        return Button { pickedMonth = next == current ? nil : next } label: {
            Image(systemName: icon).font(.headline)
                .frame(width: 44, height: 44).background(DailyTheme.blue.opacity(0.10), in: .circle)
        }
        .accessibilityLabel(title)
        .disabled(next == nil)
    }
}

struct BudgetMonthlyExport: View {
    @Environment(DailyStore.self) private var store
    let report: BudgetMonth

    var body: some View {
        DailySection("この月の支出を保存", systemImage: "doc") {
            Text(report.expenses.isEmpty ? "保存する支出がありません。" :
                    "支出と、使ったカテゴリを書き出します。月別ファイルは保存専用で、アプリへの追加取り込みはできません。")
                .font(.callout).foregroundStyle(Color.primary.opacity(0.76))
            JSONFileControls(name: "daily-routine-budget-\(report.month).json", context: report.month,
                             export: { try BudgetFiles.exportMonth(store.data, month: report.month) })
                .disabled(report.expenses.isEmpty)
        }
    }
}

struct BudgetUnavailable: View {
    var body: some View {
        ContentUnavailableView("家計簿を開けません", systemImage: "exclamationmark.triangle",
                               description: Text("支出や収支項目の形式を確認してください。記録は変更していません。"))
    }
}
