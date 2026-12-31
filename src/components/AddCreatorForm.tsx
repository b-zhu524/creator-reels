"use client";

import { useActionState } from "react";
import { submitCreator } from "@/app/creators/actions";
import type { AddResult } from "@/lib/creators";

/** What the user typed is part of the result, so that they can correct it after an error. */
type FormState = { input: string; result: AddResult } | null;

async function submit(_: FormState, form: FormData): Promise<FormState> {
  const input = String(form.get("channel") ?? "");
  try {
    return { input, result: await submitCreator(input) };
  } catch {
    // The server can't be reached, or it failed to save. Uncaught, this would replace the whole page.
    return { input, result: { error: "That creator couldn't be added. Please try again." } };
  }
}

export function AddCreatorForm() {
  const [state, action, isPending] = useActionState(submit, null);
  // Hidden while a new answer is on its way, so that screen readers announce the same error again.
  const result = isPending ? undefined : state?.result;
  const error = result && "error" in result ? result.error : null;
  const added = result && "added" in result ? result.added : null;

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="channel" className="text-sm font-medium text-neutral-300">
        YouTube channel
      </label>
      <div className="flex gap-2">
        <input
          id="channel"
          name="channel"
          type="text"
          // React resets the form after each submit, so this keeps only input that has to be corrected.
          defaultValue={state && "error" in state.result ? state.input : ""}
          placeholder="@name, URL or ID"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : "channel-error"}
          className="h-12 min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-4 text-base placeholder:text-neutral-500 focus:border-white focus:outline-none aria-invalid:border-red-400"
        />
        <button
          type="submit"
          // Not `disabled`, which would take the focus away. Enter in the field also clicks this button.
          aria-disabled={isPending}
          onClick={(event) => {
            if (isPending) event.preventDefault();
          }}
          className="h-12 shrink-0 rounded-xl bg-white px-4 font-semibold text-black outline-offset-2 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-300 aria-disabled:opacity-50"
        >
          Add creator
        </button>
      </div>
      {error !== null && (
        <p id="channel-error" role="alert" className="text-sm break-words text-red-400">
          {error}
        </p>
      )}
      <p role="status" className="text-sm break-words text-green-400">
        {added !== null && `Added ${added}`}
      </p>
    </form>
  );
}
