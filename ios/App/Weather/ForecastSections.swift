import SwiftUI

struct ForecastSections: View {
    let forecast: Forecast
    let now: Date
    @State private var selected: String?
    @ScaledMetric(relativeTo: .body) private var dayWidth: CGFloat = 94
    @ScaledMetric(relativeTo: .body) private var hourWidth: CGFloat = 228

    var body: some View {
        let today = JST.day(now)
        let date = forecast.selectedDate(selected, today: today)
        VStack(alignment: .leading, spacing: 18) {
            if let day = forecast.days.first(where: { $0.date == today }) { current(day) }
            DailySection("週間天気予報", systemImage: "calendar") {
                Text("日付を選ぶと、下に時間別の予報が表示されます。")
                    .font(.subheadline).foregroundStyle(.secondary)
                ForecastGrid(minimum: dayWidth, spacing: 8) {
                    ForEach(forecast.days) { day in
                        ForecastDayButton(day: day, isToday: day.date == today, selected: day.date == date) {
                            selected = day.date
                        }
                    }
                }
            }
            if let day = forecast.days.first(where: { $0.date == date }) {
                let hours = forecast.hours(for: day.date, now: now)
                let title = day.date == today ? "これからの24時間" : "\(day.label)の時間別予報"
                DailySection(title, systemImage: "clock", tint: DailyTheme.teal) {
                    if hours.isEmpty {
                        Text("この日の時間別予報はありません。").foregroundStyle(.secondary)
                    } else {
                        Text(day.date == today ? "次の予報時刻から、翌日分を含めて表示します。" : day.description)
                            .font(.subheadline).foregroundStyle(.secondary)
                        ForecastGrid(minimum: hourWidth, spacing: 10) {
                            ForEach(hours) { hour in
                                HourTile(hour: hour, tomorrow: hour.date != day.date)
                            }
                        }
                    }
                }
            }
        }
        .monospacedDigit()
        .fixedSize(horizontal: false, vertical: true)
    }

    private func current(_ day: Forecast.Day) -> some View {
        DailySection("今日の天気　\(day.label)", systemImage: "sun.max.fill", tint: DailyTheme.warm) {
            HStack(alignment: .center, spacing: 14) {
                SkySymbol(sky: day.weather).font(.largeTitle)
                Text(day.weather?.label ?? "天気不明").font(.title2.bold())
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 24) { measures(day) }.fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 8) { measures(day) }
            }
            Text(day.description).font(.subheadline).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func measures(_ day: Forecast.Day) -> some View {
        Text("最高 \(measure(day.high, "℃"))").foregroundStyle(DailyTheme.warm)
        Text("最低 \(measure(day.low, "℃"))").foregroundStyle(DailyTheme.blue)
        Text("降水確率 \(measure(day.precipitation, "%"))").foregroundStyle(DailyTheme.teal)
    }
}

private struct ForecastDayButton: View {
    let day: Forecast.Day
    let isToday: Bool
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Text(isToday ? "今日" : day.label).font(.subheadline.weight(.semibold))
                SkySymbol(sky: day.weather).font(.title2)
                Text(day.weather?.label ?? "天気不明").font(.caption)
                Text("\(measure(day.high, "°")) / \(measure(day.low, "°"))").font(.subheadline.weight(.medium))
                Label(measure(day.precipitation, "%"), systemImage: "drop.fill")
                    .font(.caption.weight(.semibold)).foregroundStyle(DailyTheme.teal)
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, minHeight: 128, maxHeight: .infinity)
            .padding(.vertical, 10)
            .background(selected ? DailyTheme.blue.opacity(0.10) : DailyTheme.background,
                        in: .rect(cornerRadius: 14))
            .overlay {
                if selected { RoundedRectangle(cornerRadius: 14).strokeBorder(DailyTheme.blue, lineWidth: 2) }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isToday ? "今日、\(day.label)" : day.label)
        .accessibilityValue("\(day.weather?.label ?? "天気不明")、最高 \(measure(day.high, "度"))、最低 \(measure(day.low, "度"))、降水確率 \(measure(day.precipitation, "%"))")
        .accessibilityHint("時間別の予報を表示します")
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("weather.day.\(day.date)")
    }
}

private struct HourTile: View {
    let hour: Forecast.Hour
    let tomorrow: Bool

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) { summary; Spacer(minLength: 0); details }
                .fixedSize(horizontal: true, vertical: false)
            VStack(alignment: .leading, spacing: 8) { summary; details }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(DailyTheme.background, in: .rect(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }

    private var summary: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text((tomorrow ? "翌日 " : "") + hour.time.suffix(5)).font(.headline)
            HStack(spacing: 6) {
                SkySymbol(sky: hour.weather)
                Text(hour.weather?.label ?? "天気不明")
            }
            Text(measure(hour.temperature, "℃")).font(.title3.weight(.semibold))
        }
    }

    private var details: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text("降水確率 \(measure(hour.precipitation, "%"))")
            Text("湿度 \(measure(hour.humidity, "%"))")
            Text("風速 \(measure(hour.windSpeed, " km/h"))")
        }
        .font(.subheadline)
        .foregroundStyle(.secondary)
    }
}

private func measure(_ value: Int?, _ unit: String) -> String {
    value.map { "\($0)\(unit)" } ?? "不明"
}

private struct SkySymbol: View {
    let sky: WeatherSky?

    var body: some View {
        Group {
            switch sky {
            case .sunny: Image(systemName: "sun.max.fill").foregroundStyle(DailyTheme.warm)
            case .partlyCloudy: Image(systemName: "cloud.sun.fill").foregroundStyle(DailyTheme.blue, DailyTheme.warm)
            case .cloudy: Image(systemName: "cloud.fill").foregroundStyle(.secondary)
            case .rainy: Image(systemName: "cloud.rain.fill").foregroundStyle(DailyTheme.blue)
            case .snowy: Image(systemName: "snowflake").foregroundStyle(DailyTheme.teal)
            case nil: Image(systemName: "questionmark.circle").foregroundStyle(.secondary)
            }
        }
        .accessibilityHidden(true)
    }
}
