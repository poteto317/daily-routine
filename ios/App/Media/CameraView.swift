import AVFoundation
import SwiftUI

/// 音声・写真ライブラリには接続しない。撮影した静止画はメモリから確認画面へ渡す。
struct CameraView: View {
    let finish: @MainActor (Result<Data, PhotoError>?) -> Void
    @State private var camera = StillCamera()
    @State private var device: AVCaptureDevice?
    @State private var capturing = false
    @State private var closed = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                ZStack {
                    Color.black
                    if let device { CameraPreview(camera: camera, device: device) }
                    else { ProgressView("カメラを準備中…").foregroundStyle(.white).tint(.white) }
                }
                .clipped()
                Button {
                    guard !capturing, !closed else { return }
                    capturing = true
                    camera.capture { result in close(result) }
                } label: {
                    if capturing { ProgressView("撮影中…") }
                    else { Label("撮影する", systemImage: "camera.fill").font(.headline) }
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(capturing || device == nil)
                .padding(.bottom)
            }
            .navigationTitle("個人情報を隠して撮影")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { close(nil) }.keyboardShortcut(.cancelAction)
                }
            }
        }
        .onAppear {
            camera.start { source in
                guard !closed else { return }
                if let source { device = source } else { close(.failure(.camera)) }
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVCaptureSession.runtimeErrorNotification,
                                                         object: camera.session)) { _ in close(.failure(.camera)) }
        .onDisappear {
            closed = true
            camera.stop()
        }
    }

    private func close(_ result: Result<Data, PhotoError>?) {
        guard !closed else { return }
        closed = true
        finish(result)
    }
}

private struct CameraPreview: UIViewRepresentable {
    let camera: StillCamera
    let device: AVCaptureDevice

    final class Preview: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var observation: NSKeyValueObservation?
    }

    func makeUIView(context: Context) -> Preview {
        let view = Preview()
        guard let layer = view.layer as? AVCaptureVideoPreviewLayer else { return view }
        layer.videoGravity = .resizeAspect
        layer.session = camera.session
        let rotation = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: layer)
        camera.rotation = rotation
        view.observation = rotation.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) {
            [weak layer] coordinator, _ in
            let angle = coordinator.videoRotationAngleForHorizonLevelPreview
            guard let connection = layer?.connection, connection.isVideoRotationAngleSupported(angle) else { return }
            connection.videoRotationAngle = angle
        }
        return view
    }

    func updateUIView(_ view: Preview, context: Context) {}
}

/// セッションの開始・停止と撮影の状態は専用キューに直列化する。プレビューの回転はメインで取得する。
private final class StillCamera: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
    let session = AVCaptureSession()
    @MainActor var rotation: AVCaptureDevice.RotationCoordinator?
    private let queue = DispatchQueue(label: "io.github.poteto317.dailyroutine.camera")
    private let output = AVCapturePhotoOutput()
    private var pending: (@MainActor (Result<Data, PhotoError>) -> Void)?
    private var bytes: Data?

    func start(ready: @escaping @MainActor (AVCaptureDevice?) -> Void) {
        queue.async { [self] in
            guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized,
                  let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
                    ?? AVCaptureDevice.default(for: .video),
                  let input = try? AVCaptureDeviceInput(device: device),
                  session.canAddInput(input) else {
                Task { @MainActor in ready(nil) }
                return
            }
            session.addInput(input)
            guard session.canAddOutput(output) else {
                Task { @MainActor in ready(nil) }
                return
            }
            session.addOutput(output)
            session.startRunning()
            let running = session.isRunning
            Task { @MainActor in ready(running ? device : nil) }
        }
    }

    @MainActor
    func capture(finish: @escaping @MainActor (Result<Data, PhotoError>) -> Void) {
        let angle = rotation?.videoRotationAngleForHorizonLevelCapture
        queue.async { [self] in
            guard session.isRunning, !session.isInterrupted,
                  AVCaptureDevice.authorizationStatus(for: .video) == .authorized,
                  let connection = output.connection(with: .video), connection.isActive,
                  let angle, connection.isVideoRotationAngleSupported(angle) else {
                Task { @MainActor in finish(.failure(.camera)) }
                return
            }
            connection.videoRotationAngle = angle
            pending = finish
            output.capturePhoto(with: AVCapturePhotoSettings(), delegate: self)
        }
    }

    func stop() {
        queue.async { [self] in
            pending = nil
            bytes = nil
            session.stopRunning()
        }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        let data = error == nil ? photo.fileDataRepresentation() : nil
        queue.async { [self] in
            if pending != nil { bytes = data }
        }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishCaptureFor settings: AVCaptureResolvedPhotoSettings,
                     error: Error?) {
        queue.async { [self] in
            guard let finish = pending else { return }
            pending = nil
            defer { bytes = nil }
            guard error == nil, let data = bytes, !data.isEmpty else {
                Task { @MainActor in finish(.failure(.camera)) }
                return
            }
            Task { @MainActor in
                finish(data.count <= PhotoProcessor.inputLimit ? .success(data) : .failure(.tooLarge))
            }
        }
    }
}
