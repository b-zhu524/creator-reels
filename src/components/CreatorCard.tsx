"use client";

import { type ReactNode, startTransition, useId, useOptimistic, useState } from "react";
import { submitFeedMix, submitMuted, submitPastedVideo, submitRemoval } from "@/app/creators/actions";
import { AddForm } from "@/components/AddForm";
import type { Creator, FeedMix } from "@/lib/creators";

const FEED_MIXES: Record<FeedMix, string> = {
  both: "Shorts + clips",
  shorts: "Shorts only",
  clips: "Clips only",
};

type Settings = { muted: boolean; feedMix: FeedMix; isRemoving: boolean };

type Props = Pick<Creator, "id" | "muted" | "feedMix"> & {
  /** Says who the creator is. */
  children: ReactNode;
};

/** Moves the focus to the card after this one, or else the one before, or else the page's heading. */
function focusNeighbour(element: HTMLElement) {
  const card = element.closest("li");
  const next =
    card?.nextElementSibling ?? card?.previousElementSibling ?? document.querySelector("h1");
  if (next instanceof HTMLElement) next.focus({ preventScroll: true });
}

/** One creator in the list, with their settings. Changes show at once, and are undone if saving fails. */
export function CreatorCard({ id, muted, feedMix, children }: Props) {
  const [shown, showChange] = useOptimistic(
    { muted, feedMix, isRemoving: false },
    (settings: Settings, change: Partial<Settings>) => ({ ...settings, ...change }),
  );
  const [hasFailed, setHasFailed] = useState(false);
  // The controls have the same names on every card, so each is described by whose it is.
  const aboutId = useId();

  function save(change: Partial<Settings>, submit: () => Promise<void>) {
    setHasFailed(false);
    startTransition(async () => {
      showChange(change);
      try {
        await submit();
      } catch {
        setHasFailed(true);
      }
    });
  }

  const remove = (button: HTMLButtonElement) =>
    save({ isRemoving: true }, async () => {
      await submitRemoval(id);
      // This card is about to go away, and the focus with it, unless the user has moved on.
      if (document.activeElement === button) focusNeighbour(button);
    });

  return (
    <li tabIndex={-1} className="flex flex-col gap-3 py-4 focus-visible:outline-2 focus-visible:outline-white">
      <div className="flex items-center gap-3">
        <div id={aboutId} className="min-w-0 flex-1">
          {children}
        </div>
        <button
          type="button"
          aria-describedby={aboutId}
          // Not `disabled`, which would take the focus away.
          aria-disabled={shown.isRemoving}
          onClick={({ currentTarget }) => {
            if (!shown.isRemoving) remove(currentTarget);
          }}
          className="h-11 shrink-0 rounded-xl px-3 text-sm font-medium text-red-400 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800 aria-disabled:opacity-50"
        >
          Remove
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm text-neutral-300">
        <label className="flex h-11 items-center gap-2">
          <input
            type="checkbox"
            role="switch"
            aria-describedby={aboutId}
            autoComplete="off"
            checked={shown.muted}
            onChange={({ target: { checked } }) => save({ muted: checked }, () => submitMuted(id, checked))}
            className="relative h-7 w-12 shrink-0 appearance-none rounded-full bg-neutral-700 outline-offset-2 transition-colors before:absolute before:top-1 before:left-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-green-600 checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-white"
          />
          Muted
        </label>
        <label className="flex items-center gap-2">
          Feed mix
          <select
            aria-describedby={aboutId}
            // Otherwise Firefox shows the choice from before a reload.
            autoComplete="off"
            value={shown.feedMix}
            onChange={({ target }) => {
              const choice = target.value as FeedMix;
              save({ feedMix: choice }, () => submitFeedMix(id, choice));
            }}
            // iOS zooms in on controls with text smaller than 16px.
            className="h-11 rounded-xl border border-neutral-700 bg-neutral-900 px-2 text-base text-white focus:border-white focus:outline-none"
          >
            {Object.entries(FEED_MIXES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {hasFailed && (
        <p role="alert" className="text-sm text-red-400">
          That change couldn&apos;t be saved. Please try again.
        </p>
      )}
      <AddForm
        label="TikTok or Instagram URL"
        placeholder="Paste a video's URL"
        button="Add video"
        failure="That video couldn't be added. Please try again."
        aboutId={aboutId}
        submit={(input) => submitPastedVideo(id, input)}
      />
    </li>
  );
}
