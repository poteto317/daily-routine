import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useDismissKeyboardOnSubmit } from "@/hooks/useDismissKeyboardOnSubmit";
import { LabeledField } from "@/components/LabeledField";
import texts from "./locales/ja.json";
import { Alert, Button, panel } from "./controls";

export type FormActions<T> = {
  onSave: (value: T) => void;
  onCancel: () => void;
  saveError?: string;
};
export const fieldStyle =
  "block min-h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-teal-600 focus:outline-2 focus:outline-teal-600/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-50 dark:scheme-dark";
const labelStyle =
  "mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200";
type FieldProps = {
  label: string;
  optional?: boolean;
  value: string;
  onValue: (value: string) => void;
} & Pick<
  ComponentProps<"input">,
  "type" | "inputMode" | "placeholder" | "min" | "max"
>;

export function Field({
  label,
  optional,
  value,
  onValue,
  ...rest
}: FieldProps) {
  return (
    <LabeledField
      label={label}
      labelClassName={labelStyle}
      labelAdornment={
        optional ? (
          <span className="mb-1.5 text-xs text-slate-500 dark:text-slate-400">
            {texts.common.optional}
          </span>
        ) : undefined
      }
    >
      {(id) => (
        <input
          {...rest}
          required={!optional}
          id={id}
          value={value}
          onChange={(e) => onValue(e.target.value)}
          className={fieldStyle}
        />
      )}
    </LabeledField>
  );
}

export function Notes({
  value,
  onValue,
  placeholder,
}: Pick<FieldProps, "value" | "onValue" | "placeholder">) {
  return (
    <LabeledField label={texts.common.note} labelClassName={labelStyle}>
      {(id) => (
        <textarea
          rows={2}
          id={id}
          value={value}
          onChange={(e) => onValue(e.target.value)}
          placeholder={placeholder}
          className={fieldStyle}
        />
      )}
    </LabeledField>
  );
}

type ShoppingFormProps = {
  children: ReactNode;
  submit: string;
  onSubmit: () => void;
  onCancel: () => void;
  error?: string;
  validationError?: string;
};

export function ShoppingForm({
  children,
  submit,
  onSubmit,
  onCancel,
  error: saveError,
  validationError,
}: ShoppingFormProps) {
  const composing = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const error = (submitted && validationError) || saveError;
  const { handleSubmit } = useDismissKeyboardOnSubmit({
    canSubmit: !validationError,
    onSubmit,
  });
  return (
    <form
      className={panel + " space-y-5 p-4 sm:p-6"}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
      }}
      onBlur={() => {
        composing.current = false;
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (composing.current) return;
        setSubmitted(true);
        handleSubmit();
      }}
      noValidate
    >
      {children}
      {error && <Alert message={error} />}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onCancel}>{texts.common.cancel}</Button>
        <Button type="submit" tone="primary" className="grow">
          {submit}
        </Button>
      </div>
    </form>
  );
}
