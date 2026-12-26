/** 写真を判定に送れる形にできないときのエラー（文言は UI 側で対応） */
export class UnreadablePhotoError extends Error {
  constructor() {
    super("unreadable photo");
    this.name = "UnreadablePhotoError";
  }
}
