"use client";

import { useActionState, useId } from "react";
import type { AddResult } from "@/lib/creators";

/** What the user typed is part of the result, so that they can correct it after an error. */
type FormState = { input: string; result: AddResult } | null;

type Props = {
  label: string;
  placeholder: string;
  button: string;
  /** Shown when the server can't be reached, or fails to save. */
  failure: string;
  /** The page's main form stands out. The others are quieter. */
  isMain?: boolean;
  /** The ID of an element that says what the form belongs to, if its label doesn't. */
  aboutId?: string;
  submit: (input: string) => Promise<AddResult>;
};

/** A text box and a button that add one thing, with the answer below them. */
export function AddForm({ label, placeholder, button, failure, isMain = false, aboutId, submit }: Props) {
  const [state, action, isPending] = useActionState(async (_: FormState, form: FormData): Promise<FormState> => {
    const input = String(form.get("input") ?? "");
    try {
      return { input, result: await submit(input) };
    } catch {
      // Uncaught, this would replace the whole page.
      return { input, result: { error: failure } };
    }
  }, null);
  const inputId = useId();
  const errorId = useId();
  // Hidden while a new answer is on its way, so that screen readers announce the same error again.
  const result = isPending ? undefined : state?.result;
  const error = result && "error" in result ? result.error : null;
  const added = result && "added" in result ? result.added : null;
  const describedBy = [aboutId, error === null ? undefined : errorId].filter(Boolean).join(" ");
  const size = isMain ? "h-12 px-4" : "h-11 px-3";

  return (
    <form action={action} className={`flex flex-col ${isMain ? "gap-3" : "gap-2"}`}>
      <label htmlFor={inputId} className="text-sm font-medium text-neutral-300">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          name="input"
          type="text"
          // React resets the form after each submit, so this keeps only input that has to be corrected.
          defaultValue={state && "error" in state.result ? state.input : ""}
          placeholder={placeholder}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={describedBy || undefined}
          className={`${size} min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 text-base placeholder:text-neutral-500 focus:border-white focus:outline-none aria-invalid:border-red-400`}
        />
        <button
          type="submit"
          aria-describedby={aboutId}
          // Not `disabled`, which would take the focus away. Enter in the field also clicks this button.
          aria-disabled={isPending}
          onClick={(event) => {
            if (isPending) event.preventDefault();
          }}
          className={`${size} shrink-0 rounded-xl outline-offset-2 focus-visible:outline-2 focus-visible:outline-white aria-disabled:opacity-50 ${
            isMain
              ? "bg-white font-semibold text-black active:bg-neutral-300"
              : "bg-neutral-800 text-sm font-medium text-white active:bg-neutral-700"
          }`}
        >
          {button}
        </button>
      </div>
      {error !== null && (
        <p id={errorId} role="alert" className="text-sm break-words text-red-400">
          {error}
        </p>
      )}
      {/* A pasted video's title can be the post's whole caption. */}
      <p role="status" className="line-clamp-2 text-sm break-words text-green-400">
        {added !== null && `Added ${added}`}
      </p>
    </form>
  );
}
