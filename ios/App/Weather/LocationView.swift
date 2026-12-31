import SwiftUI

struct LocationView: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var saving = false
    @State private var confirming: WeatherSelection?
    @State private var problem: String?
    @State private var notice: String?

    var body: some View {
        DailyPage("天気の地域", systemImage: "map", subtitle: "保存した地点はこの端末だけで使います。") {
            if !store.weatherEnabled {
                Text("天気予報はオフです。設定で表示をオンにしてください。")
            } else if let choice = try? WeatherSelection(store.local) {
                DailySection("予報を表示する地域", systemImage: "mappin.and.ellipse") {
                    let place = choice.place
                    Text(place.name ?? WeatherCache.name(store.local, point: place.point, now: store.now) ?? "保存した現在地")
                        .font(.title2.bold())
                    Text(place.point.label + (choice.accepted ? "　保存済み" : "　初期設定"))
                        .font(.subheadline).foregroundStyle(.secondary)
                    if choice.accepted && !store.isLocalOnly {
                        Toggle("起動時にも更新する", isOn: Binding(get: { choice.preload }, set: { value in
                            save { local in try choice.select(place, preload: value, in: &local) }
                        }))
                        .accessibilityIdentifier("location.preload")
                        Text("起動時に保存した座標をOpen-Meteoに送信して予報を先読みします。"
                             + (place.name == nil ? "地名が必要なときはAppleにも送信します。" : "")
                             + "現在地は取り直しません。")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    if !choice.accepted { Text("保存済みの地域はありません。").foregroundStyle(.secondary) }
                    RecordActions {
                        if choice.accepted {
                            Button("予報を見る", systemImage: "cloud.sun") { navigation.open("weather") }
                                .buttonStyle(.borderedProminent)
                        }
                        Button("地域をリセット", role: .destructive) { confirming = choice }
                            .buttonStyle(.bordered).disabled(!choice.accepted)
                            .accessibilityIdentifier("location.reset")
                    }
                    if saving { ProgressView("保存中…") }
                    if let problem { Text(problem).foregroundStyle(.red) }
                    if let notice { Text(notice).foregroundStyle(.secondary) }
                }
                .disabled(saving)
                DailySection("地域を選ぶ", systemImage: "location", tint: DailyTheme.teal) {
                    WeatherPlaceControls(choice: choice, allowsSearch: true)
                }
                .disabled(saving)
                WeatherCredits(search: true, reverse: true)
            } else {
                WeatherLocationFailure()
            }
        }
        .confirmationDialog("地域をリセットしますか？", isPresented: Binding(
            get: { confirming != nil }, set: { if !$0 { confirming = nil } }
        ), titleVisibility: .visible, presenting: confirming) { selected in
            Button("リセットする", role: .destructive) {
                save(success: "地域をリセットしました。") { local in try selected.reset(in: &local) }
            }
            Button("キャンセル", role: .cancel) {}
        } message: { selected in
            Text("「\(selected.place.name ?? selected.place.point.label)」の設定と、保存済みの予報・地名を削除し、東京に戻します。起動時の更新も停止します。")
        }
    }

    private func save(success: String? = nil, _ apply: @escaping (inout J) throws -> Void) {
        guard !saving else { return }
        saving = true
        problem = nil
        notice = nil
        Task {
            defer { saving = false }
            do {
                try await store.editLocal(apply)
                notice = success
            } catch {
                problem = WeatherError.message(error)
            }
        }
    }
}

struct WeatherLocationFailure: View {
    @Environment(DailyStore.self) private var store

    var body: some View {
        let expected = store.local[WeatherSelection.key]
        DailySection("地域設定を確認してください", systemImage: "exclamationmark.triangle", tint: DailyTheme.warm) {
            Text(WeatherError.corrupt.localizedDescription)
            DeleteRecordButton("読み取れない天気の地域設定", message: "保存済みの地域設定と予報・地名を削除し、東京に戻します。") {
                try await store.editLocal { local in
                    guard local[WeatherSelection.key] == expected, (try? WeatherSelection(local)) == nil else {
                        throw ProfileError.conflict
                    }
                    local.fields.removeValue(forKey: WeatherSelection.key)
                    local.fields.removeValue(forKey: WeatherCache.forecastKey)
                    local.fields.removeValue(forKey: WeatherCache.namesKey)
                }
            }
        }
    }
}
