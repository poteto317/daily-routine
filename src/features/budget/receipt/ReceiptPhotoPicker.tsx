import {
  type ChangeEvent,
  type MouseEvent,
  useCallback,
  useId,
  useState,
} from "react";
import texts from "../locales/ja.json";
import { ReceiptCamera } from "./ReceiptCamera";

const t = texts.receipt;

type Props = { onPhoto: (photo: File | { jpeg: string }) => void };

export const ReceiptPhotoPicker = ({ onPhoto }: Props) => {
  const noteId = useId();
  const [mode, setMode] = useState<"picker" | "camera" | "error">("picker");
  const closeCamera = useCallback(
    (failed: boolean) => setMode(failed ? "error" : "picker"),
    [],
  );
  const openCamera = (event: MouseEvent<HTMLInputElement>) => {
    // タッチ端末では高解像度のネイティブ撮影を優先する。
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.matchMedia?.("(pointer: fine)").matches
    )
      return;
    event.preventDefault();
    setMode("camera");
  };
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) onPhoto(file);
  };
  if (mode === "camera")
    return (
      <ReceiptCamera
        onClose={closeCamera}
        onCapture={(jpeg) => {
          closeCamera(false);
          onPhoto({ jpeg });
        }}
      />
    );
  return (
    <>
      <div className="flex flex-wrap gap-2 text-center text-sm font-bold">
        <label className="flex grow cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-3 text-white hover:bg-emerald-800 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:ring-offset-2">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v13H2V7a1 1 0 0 1 1-1Z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          {t.take}
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            capture="environment"
            onClick={openCamera}
            aria-describedby={noteId}
            onChange={choose}
          />
        </label>
        <label className="grow cursor-pointer rounded-lg border border-emerald-700 bg-white px-3 py-3 text-emerald-800 hover:bg-emerald-50 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:ring-offset-2">
          {t.choose}
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            aria-describedby={noteId}
            onChange={choose}
          />
        </label>
      </div>
      <p
        id={noteId}
        className="text-xs leading-relaxed text-slate-600 dark:text-slate-800"
      >
        {t.notice}
        <br />
        {t.limitNote}
      </p>
      {mode === "error" && (
        <p role="alert" className="text-red-800">
          {t.cameraFailed}
        </p>
      )}
    </>
  );
};
