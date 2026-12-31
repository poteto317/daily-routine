import SwiftUI

private struct WeatherServiceKey: EnvironmentKey {
    static let defaultValue = WeatherService.live
}

extension EnvironmentValues {
    var weatherService: WeatherService {
        get { self[WeatherServiceKey.self] }
        set { self[WeatherServiceKey.self] = newValue }
    }
}

struct WeatherView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.weatherService) private var service

    var body: some View {
        DailyPage("天気予報", systemImage: "cloud.sun.fill", subtitle: "週間・時間別の予報を日本時間で表示します。") {
            if !store.weatherEnabled {
                Text("天気予報はオフです。設定で表示をオンにしてください。")
            } else if let choice = try? WeatherSelection(store.local) {
                WeatherPanel(store: store, service: service, choice: choice)
                    .id(choice.revision)
            } else {
                WeatherLocationFailure()
            }
        }
    }
}

private struct WeatherPanel: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var flow: WeatherFlow
    @State private var job: Task<Void, Never>?
    @State private var stopped = false
    let choice: WeatherSelection

    init(store: DailyStore, service: WeatherService, choice: WeatherSelection) {
        self.choice = choice
        _flow = State(initialValue: WeatherFlow(store: store, service: service))
    }

    var body: some View {
        let saved = flow.cached
        DailySection(flow.label, systemImage: "mappin.and.ellipse") {
            if let saved {
                Text("最終更新　\(updated(saved.updated))　日本時間").font(.subheadline).foregroundStyle(.secondary)
            } else if !choice.accepted {
                Text("東京の予報を見るか、地域を選んでください。保存・送信の前に地点を確認できます。")
            }
            if choice.accepted && store.isLocalOnly {
                Text("取得ボタンを押したときだけ、保存した座標をOpen-Meteoに送信します。"
                     + (choice.place.name == nil ? "地名の取得には同じ座標をAppleにも送信します。" : ""))
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            if flow.loading && !stopped {
                ProgressView(saved == nil ? "天気予報を取得中…" : "前回の予報を表示しています。更新中…")
            } else if stopped {
                Text("取得を中止しました。").foregroundStyle(.secondary)
            } else if let problem = flow.problem {
                Text(problem + (saved == nil ? "" : " 前回の予報を表示しています。")).foregroundStyle(.red)
            } else if saved?.age == .stale {
                Text("前回の予報を表示しています。").foregroundStyle(.secondary)
            }
            if let message = flow.nameProblem { Text(message).font(.subheadline).foregroundStyle(.secondary) }
            RecordActions {
                if choice.accepted {
                    if flow.loading && !stopped {
                        Button("取得を中止") {
                            stopped = true
                            cancel()
                            flow.cancelSharedPreload()
                        }
                        .buttonStyle(.bordered)
                    } else {
                        Button(saved == nil ? (flow.problem == nil ? "予報を取得" : "再試行") : "更新する",
                               systemImage: "arrow.clockwise") {
                            stopped = false
                            start(.manual)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(flow.loading)
                        .accessibilityIdentifier("weather.refresh")
                    }
                }
                Button("地域を選ぶ", systemImage: "map") { navigation.open("location") }
                    .buttonStyle(.bordered).accessibilityIdentifier("weather.locations")
            }
            WeatherPlaceControls(choice: choice, allowsSearch: false)
        }
        .onAppear(perform: refreshIfNeeded)
        .onDisappear(perform: cancel)
        .onChange(of: saved?.age) { old, new in
            if old == .fresh && new != .fresh { refreshIfNeeded() }
        }
        .onChange(of: store.today) { _, _ in refreshIfNeeded() }

        if let forecast = saved?.forecast {
            ForecastSections(forecast: forecast, now: store.now)
        }
        WeatherCredits(search: choice.place.name != nil && choice.place != .tokyo,
                       reverse: choice.place.name == nil)
    }

    private func refreshIfNeeded() {
        guard !stopped, !store.isLocalOnly, !flow.loading else { return }
        start(.automatic)
    }

    private func start(_ trigger: WeatherFlow.Trigger) {
        guard job == nil, choice.accepted, (try? WeatherSelection(store.local)) == choice else { return }
        job = Task {
            guard !Task.isCancelled, (try? WeatherSelection(store.local)) == choice else { return }
            await flow.refresh(trigger)
            if !Task.isCancelled { job = nil }
        }
    }

    private func cancel() {
        job?.cancel()
        job = nil
    }

    private func updated(_ date: Date) -> String {
        let c = JST.calendar.dateComponents([.month, .day, .hour, .minute], from: date)
        return String(format: "%d/%d %02d:%02d", c.month ?? 0, c.day ?? 0, c.hour ?? 0, c.minute ?? 0)
    }
}

struct WeatherCredits: View {
    let search: Bool
    let reverse: Bool

    var body: some View {
        DailySection("データ提供", systemImage: "info.circle") {
            RecordActions {
                Link("予報 · Open-Meteo", destination: URL(string: "https://open-meteo.com/")!)
                if search { Link("地名検索 · GeoNames", destination: URL(string: "https://www.geonames.org/")!) }
                Link("CC BY 4.0", destination: URL(string: "https://creativecommons.org/licenses/by/4.0/")!)
            }
            .buttonStyle(.bordered)
            if reverse { Text("現在地の地名はAppleの地図サービスを利用します。") }
            Text("気温・湿度・風速を整数に丸め、天気コードを日本語の表示に変換しています。")
                .font(.caption).foregroundStyle(.secondary)
        }
    }
}
