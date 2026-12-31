import { useState } from "react";

type Thumb = "thumb_up" | "thumb_down";

const THUMBS: { thumb: Thumb; label: string }[] = [
  { thumb: "thumb_up", label: "Thumbs up" },
  { thumb: "thumb_down", label: "Thumbs down" },
];

/** The two buttons that rate a clip. The last one tapped stays filled, and tapping it again changes nothing. */
export function ThumbButtons({ onChoose }: { onChoose: (thumb: Thumb) => void }) {
  const [chosen, setChosen] = useState<Thumb | null>(null);

  const choose = (thumb: Thumb) => {
    if (thumb === chosen) return;
    setChosen(thumb);
    onChoose(thumb);
  };

  return THUMBS.map(({ thumb, label }) => (
    <button
      key={thumb}
      type="button"
      aria-label={label}
      aria-pressed={thumb === chosen}
      onClick={() => choose(thumb)}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-white active:bg-white/30"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className={`size-5 stroke-white stroke-2 [stroke-linecap:round] [stroke-linejoin:round] ${thumb === chosen ? "fill-white" : "fill-none"} ${thumb === "thumb_down" ? "rotate-180" : ""}`}
      >
        <path d="M3 11h4v10H3zM7 11l4-8a3 3 0 0 1 3 3v4h5a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7" />
      </svg>
    </button>
  ));
}
