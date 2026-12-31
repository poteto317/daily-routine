import SwiftUI

struct WeatherPlaceDraft: Identifiable {
    let expected: WeatherSelection
    let place: WeatherPlace
    var id: String { place.id }

    @MainActor
    func save(to store: DailyStore, preload: Bool) async throws {
        let enabled = !store.isLocalOnly && preload
        try await store.editBoth { data, local in
            guard (data["settings"]["visibleFeatures"].fields["weather"] ?? true) == true else {
                throw ProfileError.conflict
            }
            try expected.select(place, preload: enabled, in: &local)
        }
    }
}

/// 非表示になったら検索・予報の取得を止め、確認中の地点だけはこの画面に残す。
struct WeatherPage<Content: View>: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var draft: WeatherPlaceDraft?
    let title: String
    let icon: String
    let subtitle: String
    let openForecast: Bool
    @ViewBuilder let content: (WeatherSelection, Binding<WeatherPlaceDraft?>) -> Content

    var body: some View {
        DailyPage(title, systemImage: icon, subtitle: subtitle) {
            if !store.weatherEnabled {
                Text("天気予報はオフです。設定で表示をオンにしてください。")
            } else if let choice = try? WeatherSelection(store.local) {
                content(choice, $draft)
            } else {
                WeatherLocationFailure()
            }
        }
        .sheet(item: $draft) { pending in
            PlaceConfirmation(draft: pending) {
                if openForecast && store.weatherEnabled { navigation.open("weather") }
            }
        }
        .modifier(DraftProtection(editing: draft != nil))
    }
}

private struct PlaceConfirmation: View {
    @Environment(DailyStore.self) private var store
    let draft: WeatherPlaceDraft
    let saved: () -> Void
    @State private var preload: Bool

    init(draft: WeatherPlaceDraft, saved: @escaping () -> Void) {
        self.draft = draft
        self.saved = saved
        _preload = State(initialValue: draft.expected.preload)
    }

    var body: some View {
        let place = draft.place
        RecordEditor("予報の地点を確認", isDirty: preload != draft.expected.preload, canSave: store.weatherEnabled, save: {
            try await draft.save(to: store, preload: preload)
            guard store.isCurrent else { throw ProfileError.inactive }
            saved()
        }) {
            if !store.weatherEnabled {
                Section {
                    Label("天気予報がオフになりました。保存するには設定で表示をオンにしてください。", systemImage: "info.circle")
                }
            }
            Section("この端末に保存する地域") {
                Text(place.name ?? "現在地").font(.headline)
                Text(place.point.label).monospacedDigit()
            }
            Section("送信先と目的") {
                Text("予報の取得には小数第2位までに丸めた緯度・経度をOpen-Meteoに送信します。")
                if place.name == nil {
                    Text("市区町村名を調べるため、同じ座標をAppleの地図サービスにも送信します。")
                }
                if store.isLocalOnly {
                    Text("保存後、天気画面で取得・更新ボタンを押したときだけ送信します。")
                } else {
                    Text("保存後、天気画面を開いたときや表示中に、予報を更新するために送信します。")
                }
            }
            if !store.isLocalOnly {
                Section {
                    Toggle("起動時にも更新する", isOn: $preload)
                        .accessibilityIdentifier("location.preload")
                } footer: {
                    Text("オンにすると起動時にも上記の送信先に保存済みの座標を送ります。現在地は取り直しません。地域設定で解除できます。")
                }
            }
        }
    }
}
