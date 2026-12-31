import Charts
import SwiftUI

struct WeightTrend {
    let points: [WeightPoint]
    var low: Double? { points.map(\.kg).min() }
    var high: Double? { points.map(\.kg).max() }
    var average: Double? {
        guard !points.isEmpty else { return nil }
        return points.enumerated().reduce(0) { mean, pair in
            mean + (pair.element.kg - mean) / Double(pair.offset + 1)
        }
    }
    var change: Double? {
        guard points.count > 1, let first = points.first, let last = points.last else { return nil }
        return last.kg - first.kg
    }

    init(points: [WeightPoint], count: Int) {
        self.points = Array(points.prefix(max(0, count)).reversed())
    }
}

struct WeightTrendView: View {
    let points: [WeightPoint]
    @State private var count = 30
    @State private var chosen: Date?

    var body: some View {
        let trend = WeightTrend(points: points, count: count)
        DailySection("体重の推移", systemImage: "chart.xyaxis.line", tint: DailyTheme.teal) {
            if points.count > 7 {
                LogChoice(title: "表示する件数", options: ["7", "30", "90"],
                          names: ["7": "7件", "30": "30件", "90": "90件"],
                          value: Binding(get: { String(count) }, set: {
                              count = Int($0) ?? 30
                              chosen = nil
                          }))
            }
            if let point = selected(in: trend.points) {
                Text("\(LogText.day(point.day))　\(LogText.kg(point.kg))")
                    .font(.headline).foregroundStyle(DailyTheme.teal)
            }
            if let change = trend.change, let low = trend.low, let high = trend.high, let mean = trend.average {
                if high < 1e20, low >= 1e-20 {
                    chart(trend.points, low: low, high: high)
                    Text("グラフをタップすると、その日の記録を確認できます。")
                        .font(.footnote).foregroundStyle(DailyTheme.caption)
                } else {
                    Text("グラフの表示範囲を超えています。履歴から数値を確認してください。")
                        .foregroundStyle(DailyTheme.caption)
                }
                Divider()
                RecordActions {
                    metric("最小", low)
                    metric("平均", mean)
                    metric("最大", high)
                }
                Text("期間中の変化　\(LogText.change(change))").font(.subheadline.weight(.semibold))
            } else {
                Text("2件目からグラフと前回比を表示します。").foregroundStyle(DailyTheme.caption)
            }
        }
    }

    private func selected(in rows: [WeightPoint]) -> WeightPoint? {
        guard let chosen else { return rows.last }
        func distance(_ point: WeightPoint) -> Double {
            guard let date = JST.date(point.day) else { return .infinity }
            return abs(chosen.timeIntervalSince(date))
        }
        return rows.min { distance($0) < distance($1) }
    }

    private func chart(_ rows: [WeightPoint], low: Double, high: Double) -> some View {
        let padding = max(0.2, high.ulp * 10, (high - low) * 0.15)
        let picked = selected(in: rows)
        return Chart {
            ForEach(rows) { point in
                if let date = JST.date(point.day) {
                    LineMark(x: .value("日付", date), y: .value("体重（kg）", point.kg))
                        .foregroundStyle(DailyTheme.teal)
                        .lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                    if point.id == picked?.id {
                        RuleMark(x: .value("選択日", date)).foregroundStyle(.secondary)
                            .lineStyle(StrokeStyle(lineWidth: 1, dash: [3]))
                            .accessibilityHidden(true)
                    }
                    if rows.count <= 30 || point.id == picked?.id {
                        PointMark(x: .value("日付", date), y: .value("体重（kg）", point.kg))
                            .foregroundStyle(point.id == picked?.id ? DailyTheme.blue : DailyTheme.teal)
                            .symbolSize(point.id == picked?.id ? 70 : 16)
                            .accessibilityHidden(true)
                    }
                }
            }
        }
        .chartYScale(domain: max(0, low - padding)...(high + padding))
        .chartXSelection(value: Binding(get: { chosen }, set: { if let value = $0 { chosen = value } }))
        .chartXAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let date = value.as(Date.self) {
                        Text("\(JST.calendar.component(.month, from: date))/\(JST.calendar.component(.day, from: date))")
                    }
                }
            }
        }
        .environment(\.calendar, JST.calendar)
        .environment(\.timeZone, JST.calendar.timeZone)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .frame(height: 185)
        .accessibilityIdentifier("weight.trend")
    }

    private func metric(_ name: String, _ kg: Double) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(name).font(.caption).foregroundStyle(DailyTheme.caption)
            Text(LogText.kg(kg)).font(.body.weight(.semibold))
        }
        .accessibilityElement(children: .combine)
    }
}
