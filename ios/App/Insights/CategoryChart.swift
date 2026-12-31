import Charts
import SwiftUI

struct CategoryChart: View {
    let categories: [CategorySummary]
    let wide: Bool

    var body: some View {
        DailySection("カテゴリ別達成状況", systemImage: "chart.pie.fill") {
            if categories.isEmpty {
                Text("カテゴリ別のデータがありません。").foregroundStyle(RoutinePalette.muted)
            } else {
                let layout = wide ? AnyLayout(HStackLayout(spacing: 24)) : AnyLayout(VStackLayout(spacing: 18))
                layout {
                    VStack(spacing: 12) {
                        donut
                        Text("扇形の大きさは各カテゴリの達成率に比例します。")
                            .font(.caption).foregroundStyle(RoutinePalette.muted)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: wide ? 260 : .infinity)
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(categories) { item in
                            if item.id != categories.first?.id { Divider() }
                            row(item)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }

    private var donut: some View {
        ZStack {
            if categories.contains(where: { $0.completed > 0 }) {
                Chart(categories) { item in
                    if item.completed > 0 {
                        SectorMark(angle: .value("達成率", item.rate), innerRadius: .ratio(0.72), angularInset: 1)
                            .foregroundStyle(item.category.tint)
                            .accessibilityLabel(Text(item.category.label))
                            .accessibilityValue(Text(insightPercent(item.rate)))
                    }
                }
            } else {
                Circle().strokeBorder(DailyTheme.outline, lineWidth: 24)
            }
            VStack(spacing: 2) {
                Text("\(categories.count)").font(.largeTitle.bold())
                Text("カテゴリ").font(.caption.bold()).foregroundStyle(RoutinePalette.muted)
            }
            .accessibilityElement(children: .combine)
        }
        .frame(width: 200, height: 200)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .accessibilityIdentifier("statistics.donut")
    }

    private func row(_ item: CategorySummary) -> some View {
        let name = Label(item.category.label, systemImage: item.category.symbol)
            .font(.headline).foregroundStyle(item.category.tint)
        let rate = Text(insightPercent(item.rate)).font(.headline)
        let counts = Text("\(item.completed) / \(item.total) 完了")
            .font(.subheadline).foregroundStyle(RoutinePalette.muted)
        return ViewThatFits(in: .horizontal) {
            HStack {
                VStack(alignment: .leading, spacing: 4) { name; counts }.fixedSize(horizontal: true, vertical: false)
                Spacer(minLength: 8)
                rate.fixedSize()
            }
            VStack(alignment: .leading, spacing: 4) { name; rate; counts }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("statistics.category.\(item.category.rawValue)")
    }
}
