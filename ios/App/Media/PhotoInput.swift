import CoreTransferable
import PhotosUI
import SwiftUI

/// Data の一括転送を避け、選択されたファイルの実サイズに読み込み上限を設ける。
private struct PickedPhoto: Transferable {
    let data: Data

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .image) { file in
            do { return Self(data: try LimitedFile.read(file.file, limit: PhotoProcessor.inputLimit)) }
            catch LimitedFile.Failure.overLimit { throw PhotoError.tooLarge }
        }
    }
}

struct PhotoInput: View {
    @Environment(DailyStore.self) private var store
    @Environment(SessionController.self) private var session
    @State private var localFlow = PhotoFlow()
    private let editorFlow: PhotoFlow?
    private var flow: PhotoFlow { editorFlow ?? localFlow }
    @State private var selected: PhotosPickerItem?
    @State private var showingPhotos = false
    private let purpose: PhotoPurpose
    private let receive: @MainActor (J, [J], Data?) throws -> Void
    private var receipt: Bool { purpose.operation == .receipt }

    init(_ purpose: PhotoPurpose, flow: PhotoFlow? = nil,
         onResult: @escaping @MainActor (J, [J]) throws -> Void) {
        self.init(purpose, flow: flow) { response, sent, _ in try onResult(response, sent) }
    }

    /// 判定できたレシートの写真だけを、確認画面にメモリ上で引き継ぐ。
    init(_ purpose: PhotoPurpose, flow: PhotoFlow? = nil,
         onResult: @escaping @MainActor (J, [J], Data?) throws -> Void) {
        editorFlow = flow
        self.purpose = purpose
        receive = onResult
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let reason = PhotoRequest.denial(for: store) {
                Label(store.isLocalOnly ? "端末版では写真の AI 判定を利用できません。手入力で記録できます。"
                        : reason.localizedDescription, systemImage: "icloud.slash")
                    .font(.callout).foregroundStyle(DailyTheme.caption)
            } else if !receipt && purpose.options.isEmpty {
                Label("判定できる種目がありません。先に種目を登録してください。", systemImage: "list.bullet")
            } else {
                controls
                if let issue = flow.issue {
                    Label(issue, systemImage: "exclamationmark.triangle")
                        .font(.callout).foregroundStyle(DailyTheme.warm)
                }
            }
        }
        .photosPicker(isPresented: $showingPhotos, selection: $selected, matching: .images,
                      preferredItemEncoding: .current)
        .onChange(of: selected) { _, item in
            guard let item else { return }
            selected = nil
            flow.select(store: store) {
                guard let image = try await item.loadTransferable(type: PickedPhoto.self)
                else { throw PhotoError.unreadable }
                return image.data
            }
        }
        .sheet(isPresented: .init(
            get: { flow.stage == .camera },
            set: { if !$0 && flow.stage == .camera { flow.cancel() } }
        )) {
            CameraView { result in
                guard flow.stage == .camera else { return }
                guard let result else { flow.cancel(); return }
                flow.select(store: store) { try result.get() }
            }
        }
        .onChange(of: purpose) { reset() }
        .onChange(of: store.sessionID) { reset() }
        .onChange(of: store.isCurrent) { reset() }
        .onDisappear {
            // Form の行が画面外になっても、編集画面が所有する写真の処理は続ける。
            if editorFlow == nil { reset() }
        }
    }

    @ViewBuilder
    private var controls: some View {
        if flow.busy {
            ProgressView(flow.stage == .sending ? "写真を判定中…" :
                            flow.stage == .requesting ? "カメラの許可を確認中…" : "写真を読み込み中…")
            if flow.stage == .sending {
                Text(PhotoFlow.interruption).font(.footnote).foregroundStyle(DailyTheme.caption)
            }
            Button("中止", systemImage: "xmark.circle") { flow.cancel() }
                .labelStyle(.titleAndIcon)
                .buttonStyle(.bordered).controlSize(.large)
                .keyboardShortcut(.cancelAction)
        } else {
            if let jpeg = flow.jpeg, let image = UIImage(data: jpeg) {
                preview(image)
            } else {
                Text(receipt ? "個人情報を隠し、日本円のレシートを1枚だけ写してください。"
                             : "マシンや説明プレートを、人や個人情報が写らないように撮影してください。")
                    .font(.callout)
            }
            RecordActions {
                Button(flow.stage == .preview ? "撮り直す" : "写真を撮る", systemImage: "camera") {
                    flow.openCamera(store: store)
                }
                Button(flow.stage == .preview ? "選び直す" : "写真を選ぶ", systemImage: "photo") {
                    flow.beginSelection()
                    showingPhotos = true
                }
            }
            .buttonStyle(.bordered)
        }
    }

    private func preview(_ image: UIImage) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("送信内容の確認").font(.headline).accessibilityAddTraits(.isHeader)
            Image(uiImage: image)
                .resizable().scaledToFit()
                .frame(maxWidth: .infinity, maxHeight: 320)
                .accessibilityLabel("送信する写真")
                .privacySensitive()
            Text(receipt ? "購入日、支払合計、支出カテゴリを読み取ります。"
                         : "写真に合う運動の種目を判定します。")
            Text("この写真と\(receipt ? "支出カテゴリ名" : "種目名と ID")を、Firebase 経由で Anthropic の Claude に送信します。写真はアプリに保存しません。")
                .font(.callout)
            if !purpose.options.isEmpty {
                DisclosureGroup("送信する\(receipt ? "カテゴリ" : "種目")（\(purpose.options.count)件）") {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(purpose.options.indices, id: \.self) { index in
                            let item = purpose.options[index]
                            let name = item["name"].string ?? ""
                            Text(verbatim: receipt ? name : "\(name)（\(item["id"].string ?? "")）")
                                .font(.footnote).textSelection(.enabled)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            Text(PhotoFlow.interruption).font(.footnote).foregroundStyle(DailyTheme.caption)
            RecordActions {
                Button("送信して判定", systemImage: "paperplane.fill") {
                    flow.confirm(purpose, request: PhotoRequest(session: session), store: store, receive: receive)
                }
                .dailyProminent()
                .accessibilityIdentifier("photo.confirm")
                Button("送らずに閉じる") { flow.cancel() }
                    .buttonStyle(.bordered)
                    .keyboardShortcut(.cancelAction)
            }
        }
    }

    private func reset() {
        flow.cancel()
        selected = nil
        showingPhotos = false
    }
}
