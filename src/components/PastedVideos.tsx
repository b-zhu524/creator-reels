"use client";

import { useId, useRef, useState, useTransition } from "react";
import { submitPastedVideoRemoval } from "@/app/creators/actions";
import { focusNeighbour } from "@/components/focus-neighbour";
import type { PastedVideo } from "@/lib/pasted-videos";

type Props = {
  videos: PastedVideo[];
  /** The ID of an element that says whose videos they are. */
  aboutId: string;
};

/** A creator's TikTok and Instagram videos, folded away so that many of them don't bury the next creator. */
export function PastedVideos({ videos, aboutId }: Props) {
  if (videos.length === 0) return null;
  return (
    <details className="text-sm">
      <summary
        aria-describedby={aboutId}
        className="-mx-2 h-11 cursor-pointer rounded-xl px-2 leading-11 font-medium text-neutral-300 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800"
      >
        Added videos ({videos.length})
      </summary>
      {/* Not a list, because each item of the list around it is a creator. */}
      <div role="group" aria-label="Added videos" aria-describedby={aboutId} className="flex flex-col">
        {videos.map((video) => (
          <PastedVideoRow key={video.id} video={video} />
        ))}
      </div>
    </details>
  );
}

function PastedVideoRow({ video: { id, title, originalUrl } }: { video: PastedVideo }) {
  const [isRemoving, startRemoving] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const aboutId = useId();

  function remove(button: HTMLButtonElement) {
    setHasFailed(false);
    startRemoving(async () => {
      try {
        await submitPastedVideoRemoval(id);
        // This row is about to go away, and the focus with it, unless the user has moved on.
        if (document.activeElement === button) focusNeighbour(rowRef.current, button.closest("li"));
      } catch {
        setHasFailed(true);
      }
    });
  }

  // Titles can be long captions, or the same for every video, so the URL is what tells two videos apart.
  const about = (
    <>
      <span className="line-clamp-2 break-words text-neutral-200">{title}</span>
      {originalUrl !== null && (
        <span className="block truncate text-xs text-neutral-400">{originalUrl.replace(/^https:\/\/(www\.)?/, "")}</span>
      )}
    </>
  );

  return (
    <div
      ref={rowRef}
      tabIndex={-1}
      className="rounded-xl focus-visible:outline-2 focus-visible:outline-white"
    >
      <div className="flex items-center gap-3 py-1">
        <div id={aboutId} className="min-w-0 flex-1">
          {originalUrl === null ? (
            about
          ) : (
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener"
              className="flex min-h-11 flex-col justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800"
            >
              {about}
            </a>
          )}
        </div>
        <button
          type="button"
          aria-describedby={aboutId}
          // Not `disabled`, which would take the focus away.
          aria-disabled={isRemoving}
          onClick={({ currentTarget }) => {
            if (!isRemoving) remove(currentTarget);
          }}
          className="h-11 shrink-0 rounded-xl px-3 font-medium text-red-400 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800 aria-disabled:opacity-50"
        >
          Remove
        </button>
      </div>
      {hasFailed && (
        <p role="alert" className="pb-2 text-red-400">
          That video couldn&apos;t be removed. Please try again.
        </p>
      )}
    </div>
  );
}
