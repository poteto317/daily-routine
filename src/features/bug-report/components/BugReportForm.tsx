import type { BugReportImageAttachments } from "../hooks/useBugReportImages";
import type { BugReportSubmitStatus } from "../hooks/useBugReportSubmitStatus";
import { BugReportFeedback } from "./BugReportFeedback";
import { BugReportImagePicker } from "./BugReportImagePicker";
import texts from "../locales/ja.json";

type Props = {
  description: string;
  setDescription: (value: string) => void;
  stepsToReproduce: string;
  setStepsToReproduce: (value: string) => void;
  imageAttachments: Pick<
    BugReportImageAttachments,
    "images" | "previews" | "errors" | "addImages" | "removeImage"
  >;
  /** 画像添付を使えるか。偽なら画像選択を出さない。 */
  imagesEnabled: boolean;
  status: BugReportSubmitStatus;
  errorMessage: string;
  handleSubmit: () => Promise<void>;
};

const inputClassName =
  "w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-400 bg-white dark:bg-slate-50 text-gray-900 dark:text-black focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed";

/**
 * 不具合報告の入力フォーム（プレゼンテーション）。状態は親から受け取る。
 * 画像選択は、画像添付が有効なときだけ BugReportImagePicker に委譲する。
 * フィードバックメッセージは BugReportFeedback に委譲する。
 */
export const BugReportForm = ({
  description,
  setDescription,
  stepsToReproduce,
  setStepsToReproduce,
  imageAttachments,
  imagesEnabled,
  status,
  errorMessage,
  handleSubmit,
}: Props) => {
  const isSubmitting = status === "submitting";

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleSubmit();
  };

  return (
    <form
      className="space-y-3"
      onSubmit={onSubmit}
      aria-label={texts.form.formAriaLabel}
    >
      <div>
        <label
          htmlFor="bug-description"
          className="block text-sm font-medium text-gray-700 dark:text-gray-800 mb-1"
        >
          {texts.form.descriptionLabel}
        </label>
        <textarea
          id="bug-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={texts.form.descriptionPlaceholder}
          rows={4}
          disabled={isSubmitting}
          className={inputClassName}
        />
      </div>

      <div>
        <label
          htmlFor="bug-steps"
          className="block text-sm font-medium text-gray-700 dark:text-gray-800 mb-1"
        >
          {texts.form.stepsLabel}
        </label>
        <textarea
          id="bug-steps"
          value={stepsToReproduce}
          onChange={(e) => setStepsToReproduce(e.target.value)}
          placeholder={texts.form.stepsPlaceholder}
          rows={3}
          disabled={isSubmitting}
          className={inputClassName}
        />
      </div>

      {imagesEnabled && (
        <BugReportImagePicker
          images={imageAttachments.images}
          previews={imageAttachments.previews}
          errors={imageAttachments.errors}
          disabled={isSubmitting}
          onAdd={imageAttachments.addImages}
          onRemove={imageAttachments.removeImage}
        />
      )}

      <p className="text-xs text-gray-500 dark:text-gray-600">
        {imagesEnabled
          ? texts.form.privacyNote
          : texts.form.privacyNoteWithoutImages}
      </p>

      <BugReportFeedback status={status} errorMessage={errorMessage} />

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full px-4 py-3 rounded-lg font-medium transition-all bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSubmitting ? texts.form.submittingLabel : texts.form.submitLabel}
      </button>
    </form>
  );
};
