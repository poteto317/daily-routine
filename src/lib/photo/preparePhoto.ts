import { checkPhotoDimensions } from "./photoDimensions";
import { UnreadablePhotoError } from "./unreadablePhotoError";

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_EDGE = 1568;
const JPEG_QUALITY = 0.85;
// 読み込みが返らないと判定中のまま送り直せなくなるので、打ち切る
const LOAD_TIMEOUT_MS = 30_000;
const JPEG_DATA_URL_PREFIX = "data:image/jpeg;base64,";

const getDecodedBytes = (base64: string): number =>
  (base64.length / 4) * 3 - (base64.match(/=*$/)?.[0].length ?? 0);

/** 長辺を MAX_EDGE 以下にして JPEG に描き直す（EXIF は残らない） */
const encodeAsJpeg = (
  source: ImageBitmap | HTMLVideoElement,
  sourceWidth: number,
  sourceHeight: number,
): string => {
  if (!sourceWidth || !sourceHeight) throw new UnreadablePhotoError();
  const scale = Math.min(1, MAX_EDGE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new UnreadablePhotoError();
  // JPEG は透過を持てないので、白で塗ってから描く
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);

  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  if (!dataUrl.startsWith(JPEG_DATA_URL_PREFIX)) {
    throw new UnreadablePhotoError();
  }
  const base64 = dataUrl.slice(JPEG_DATA_URL_PREFIX.length);
  if (getDecodedBytes(base64) > MAX_OUTPUT_BYTES) {
    throw new UnreadablePhotoError();
  }
  return base64;
};

/** 映像を録画せず、撮影ボタンを押した瞬間だけを送信用に描く。 */
export const captureFrame = (video: HTMLVideoElement): string =>
  encodeAsJpeg(video, video.videoWidth, video.videoHeight);

const loadBitmap = (file: File): Promise<ImageBitmap> =>
  new Promise((resolve, reject) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      reject(new UnreadablePhotoError());
    }, LOAD_TIMEOUT_MS);
    createImageBitmap(file).then(
      (bitmap) => {
        clearTimeout(timer);
        if (expired) bitmap.close();
        else resolve(bitmap);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/**
 * 選ばれた写真を、判定に送る JPEG の base64 にする。
 * できない場合は UnreadablePhotoError を、中止されていたら signal.reason を投げる。
 * 画像の読み込みは途中で止められないので、終わった後の描き直しだけをやめる。
 */
export const preparePhoto = async (
  file: File,
  signal: AbortSignal,
): Promise<string> => {
  if (file.size > MAX_INPUT_BYTES) throw new UnreadablePhotoError();
  let bitmap: ImageBitmap | null = null;
  try {
    signal.throwIfAborted();
    await checkPhotoDimensions(file);
    signal.throwIfAborted();
    bitmap = await loadBitmap(file);
    signal.throwIfAborted();
    return encodeAsJpeg(bitmap, bitmap.width, bitmap.height);
  } catch {
    signal.throwIfAborted();
    throw new UnreadablePhotoError();
  } finally {
    bitmap?.close();
  }
};
