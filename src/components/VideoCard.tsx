import Image from "next/image";
import { useCallback, useId, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { InstagramEmbed } from "@/components/InstagramEmbed";
import { SegmentPlayer } from "@/components/SegmentPlayer";
import { ThumbButtons } from "@/components/ThumbButtons";
import { TikTokPlayer } from "@/components/TikTokPlayer";
import { isOnControl } from "@/components/usePauseKey";
import type { PlayerProblem } from "@/components/useYouTubeApi";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import type { ClipFeedback } from "@/lib/clip-viewing";
import type { FeedItem } from "@/lib/feed-item";
import { hasPlayer, instagramUrl, originalLink, posterUrl, tiktokPostId } from "@/lib/original";

// A fixed language and time zone, so that the server and the browser write the same date.
const POST_DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function problemText(problem: PlayerProblem, item: FeedItem): string {
  if (problem === "video") return "This video can’t be played here.";
  if (!hasPlayer(item)) return "Couldn’t load the video from Instagram.";
  const platform = tiktokPostId(item) === null ? "YouTube" : "TikTok";
  return `Couldn’t load the video from ${platform}. Tap or press Space to try again.`;
}

type Props = {
  item: FeedItem;
  /** Whether this is the item on screen. The controls of the others can't be used. */
  isCurrent: boolean;
  /** Whether this item or the one before or after it is on screen. Only then are its player and image loaded early. */
  isNear: boolean;
  /** Whether another clip of the same video is on screen. This one then waits for that player. */
  sharesPlayer: boolean;
  /** Whether the user paused this item, or the browser didn't let it play. */
  isPaused: boolean;
  /** Nothing plays while the page is in the background. */
  isPageVisible: boolean;
  /** Called for a tap anywhere but on a control. */
  onTap: () => void;
  /** Called when the browser doesn't let this item play. It should stay the same function. */
  onBlocked: () => void;
  /** Called while a clip plays, as described in `SegmentPlayer`. It should stay the same function. */
  onProgress: (seconds: number, isRoundOver: boolean) => void;
  /** Called when the user rates a clip or opens its full video. */
  onFeedback: (feedback: ClipFeedback) => void;
  /** Called when a clip can't be played, also before it is on screen, or can again. It should stay the same function. */
  onClipFailed: (clipId: number, hasFailed: boolean) => void;
};

/** One screen of the feed. */
export function VideoCard({
  item,
  isCurrent,
  isNear,
  sharesPlayer,
  isPaused,
  isPageVisible,
  onTap,
  onBlocked,
  onProgress,
  onFeedback,
  onClipFailed,
}: Props) {
  const titleId = useId();
  const [problem, setProblem] = useState<PlayerProblem | null>(null);
  const clipId = item.kind === "clip" ? item.clipId : null;
  const changeProblem = useCallback(
    (changed: PlayerProblem | null) => {
      setProblem(changed);
      if (clipId !== null) onClipFailed(clipId, changed !== null);
    },
    [clipId, onClipFailed],
  );
  // The image of a pasted video can be gone, and browsers draw a broken one with an icon and a border.
  const [hasPosterFailed, setHasPosterFailed] = useState(false);
  const poster = hasPosterFailed ? null : posterUrl(item);
  const isPlaying = isCurrent && !isPaused && isPageVisible;
  const tiktokId = tiktokPostId(item);
  const postUrl = instagramUrl(item);
  return (
    // For the keyboard, `usePauseKey` does the same as a tap.
    <article
      aria-labelledby={titleId}
      inert={!isCurrent}
      onClick={({ target }) => {
        if (!isOnControl(target)) onTap();
      }}
      className="relative h-dvh w-full touch-manipulation snap-start snap-always overflow-hidden bg-neutral-950"
    >
      {poster && (
        <Image
          unoptimized
          fill
          src={poster}
          alt=""
          loading={isNear ? "eager" : "lazy"}
          onError={() => setHasPosterFailed(true)}
          className="object-cover"
        />
      )}
      {item.kind === "short" && isNear && (
        <YouTubePlayer
          videoId={item.videoId}
          isPlaying={isPlaying}
          onBlocked={onBlocked}
          onProblem={changeProblem}
        />
      )}
      {item.kind === "clip" && isNear && (
        <SegmentPlayer
          videoId={item.videoId}
          segments={item.segments}
          isPlaying={isPlaying}
          sharesPlayer={sharesPlayer}
          onBlocked={onBlocked}
          onProblem={changeProblem}
          onProgress={onProgress}
        />
      )}
      {tiktokId !== null && isNear && (
        <TikTokPlayer postId={tiktokId} isPlaying={isPlaying} onBlocked={onBlocked} onProblem={changeProblem} />
      )}
      {postUrl !== null && isPlaying && <InstagramEmbed url={postUrl} onProblem={changeProblem} />}
      {isPaused && problem !== "video" && <PausedIcon />}
      <Overlay item={item} titleId={titleId} problem={problem} onFeedback={onFeedback} />
    </article>
  );
}

function PausedIcon() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 m-auto flex size-20 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm"
    >
      <svg viewBox="0 0 24 24" className="ml-1 size-10 fill-white">
        <path d="M6 4v16l14-8z" />
      </svg>
    </div>
  );
}

type OverlayProps = Pick<Props, "item" | "onFeedback"> & { titleId: string; problem: PlayerProblem | null };

function Overlay({ item, titleId, problem, onFeedback }: OverlayProps) {
  const { creator, publishedAt } = item;
  const link = originalLink(item);
  const posted = new Date(publishedAt);
  // Instagram's embed needs the taps itself. All but those on the link go through to it.
  const taps = hasPlayer(item) ? "" : "pointer-events-none [&_a]:pointer-events-auto";
  return (
    <div
      className={`absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 bg-linear-to-t from-black/90 via-black/70 via-65% to-transparent px-4 pt-24 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${taps}`}
    >
      <div className="flex max-w-full items-center gap-3">
        <Avatar name={creator.name} url={creator.avatarUrl} size={40} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{creator.name}</p>
          <p className="flex items-center gap-2 text-sm text-neutral-200">
            <span>
              {/* The platforms don't say when a pasted video was posted. */}
              {item.kind === "embed" && "Added "}
              <time dateTime={posted.toISOString()}>{POST_DATE.format(posted)}</time>
            </span>
            {item.watched && (
              <span className="rounded-md bg-white/15 px-1.5 text-xs leading-5 font-medium">Watched</span>
            )}
          </p>
        </div>
      </div>
      {item.kind === "clip" && (
        <p className="max-w-full truncate rounded-md bg-white/15 px-2 py-1 text-xs font-medium">
          Clip · from {item.videoTitle}
        </p>
      )}
      <h2 id={titleId} className="line-clamp-3 max-w-full text-lg leading-snug font-medium break-words">
        {item.kind === "clip" ? item.title : item.videoTitle}
      </h2>
      {item.kind === "clip" && item.hook && (
        <p className="line-clamp-2 max-w-full text-sm leading-snug break-words text-neutral-200">{item.hook}</p>
      )}
      {problem && (
        <p role="alert" className="text-sm font-medium text-red-400">
          {problemText(problem, item)}
        </p>
      )}
      <div className="flex items-center gap-3">
        {link && (
          <a
            href={link.href}
            target="_blank"
            rel="noopener"
            onClick={() => {
              if (item.kind === "clip") onFeedback("open_full");
            }}
            className="flex h-11 items-center rounded-full bg-white/15 px-5 text-sm font-semibold backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-white active:bg-white/30"
          >
            {link.label}
          </a>
        )}
        {item.kind === "clip" && <ThumbButtons onChoose={onFeedback} />}
      </div>
    </div>
  );
}
