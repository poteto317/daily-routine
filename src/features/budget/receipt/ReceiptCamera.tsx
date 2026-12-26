import { useLayoutEffect, useRef, useState } from "react";
import { captureFrame } from "@/lib/photo/preparePhoto";
import texts from "../locales/ja.json";

const t = texts.receipt;
const stop = (stream: MediaStream) =>
  stream.getTracks().forEach((track) => track.stop());

type Props = {
  onClose: (failed: boolean) => void;
  onCapture: (jpeg: string) => void;
};

/** PC の撮影プレビュー。閉じた後で許可された映像も必ず解放する。 */
export const ReceiptCamera = ({ onClose, onCapture }: Props) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const captured = useRef(false);

  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    let closed = false;
    let stream: MediaStream | undefined;
    const fail = () => onClose(true);
    const release = () => {
      if (closed) return;
      closed = true;
      if (stream) {
        for (const track of stream.getTracks())
          track.removeEventListener("ended", fail);
        stop(stream);
      }
      video.srcObject = null;
    };
    const leave = () => {
      // pagehide では次の描画前にページが凍結されることがある。
      release();
      onClose(false);
    };
    const onVisibility = () => {
      if (document.hidden) leave();
    };

    const start = async () => {
      if (closed) return;
      if (document.hidden) return leave();
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        if (closed) {
          stop(camera);
          return;
        }
        stream = camera;
        for (const track of stream.getTracks())
          track.addEventListener("ended", fail);
        video.srcObject = stream;
        await video.play();
      } catch {
        if (!closed) fail();
      }
    };
    // StrictMode の確認用マウントではカメラを要求しない。
    queueMicrotask(() => void start());
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [onClose]);

  const capture = () => {
    if (!ready || captured.current || !ref.current) return;
    captured.current = true;
    try {
      onCapture(captureFrame(ref.current));
    } catch {
      onClose(true);
    }
  };

  return (
    <div className="space-y-3 rounded-lg bg-slate-900 p-3 text-sm text-white">
      <video
        ref={ref}
        muted
        playsInline
        aria-label={t.cameraPreview}
        onLoadedData={() => setReady(true)}
        className="mx-auto max-h-[50vh] w-full rounded-md object-contain"
      />
      {!ready && <p role="status">{t.cameraOpening}</p>}
      <p className="text-xs">{t.notice}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={capture}
          disabled={!ready}
          className="grow rounded-lg bg-emerald-700 px-3 py-3 font-bold hover:bg-emerald-800 disabled:opacity-50"
        >
          {t.shutter}
        </button>
        <button
          type="button"
          onClick={() => onClose(false)}
          className="rounded-lg bg-white px-3 py-3 text-slate-900"
        >
          {t.cancel}
        </button>
      </div>
    </div>
  );
};
