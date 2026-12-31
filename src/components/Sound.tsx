"use client";

import { createContext, useCallback, useState } from "react";
import { saveSoundChoice, wasSoundLeftOn } from "@/lib/sound-choice";

/** Whether the videos have sound. The players read it. */
export const SoundContext = createContext(false);

/**
 * The sound is off when the page opens, even if it was left on, because browsers block autoplay with sound.
 * `restore` turns it back on in that case. Call it when another video comes on screen.
 */
export function useSound() {
  const [isOn, setIsOn] = useState(false);

  const toggle = () => {
    setIsOn(!isOn);
    saveSoundChoice(!isOn);
  };

  const restore = useCallback(() => {
    // Without a tap or key press on the page so far, the browser would pause the video instead.
    if (navigator.userActivation?.hasBeenActive && wasSoundLeftOn()) setIsOn(true);
  }, []);

  return { isOn, toggle, restore };
}

/** The one button that turns the sound of all videos on or off. */
export function SoundButton({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-label={isOn ? "Mute" : "Unmute"}
      onClick={onToggle}
      className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-10 flex size-11 touch-manipulation items-center justify-center rounded-full bg-black/60 backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-white active:bg-black/80"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-6 fill-none stroke-white stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M11 5 6.5 9H3v6h3.5l4.5 4z" className="fill-white" />
        <path d={isOn ? "M15 9a4.2 4.2 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12" : "m15.5 9.5 5 5m0-5-5 5"} />
      </svg>
    </button>
  );
}
