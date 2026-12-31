// Loads Instagram's official embed script, which turns a marked blockquote into an iframe with the post.
// The page can't control the video in it. https://developers.facebook.com/docs/instagram-platform/oembed

export type InstagramEmbeds = {
  /** Turns every marked blockquote on the page into an embed. */
  process(): void;
};

let loading: Promise<InstagramEmbeds> | undefined;

/** The script's functions. It is added to the page the first time. After a failure, the next call tries again. */
export function loadInstagramEmbeds(): Promise<InstagramEmbeds> {
  loading ??= addScript().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

function addScript(): Promise<InstagramEmbeds> {
  const page = window as Window & { instgrm?: { Embeds?: InstagramEmbeds } };
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      script.remove();
      reject(new Error("Instagram's embeds could not be loaded"));
    };
    script.src = "https://www.instagram.com/embed.js";
    script.onload = () => {
      const embeds = page.instgrm?.Embeds;
      if (embeds) resolve(embeds);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
}

/** What the script looks for: an empty blockquote with the post's URL. */
export function embedMark(url: string): HTMLQuoteElement {
  const mark = document.createElement("blockquote");
  mark.className = "instagram-media";
  mark.dataset.instgrmPermalink = url;
  mark.dataset.instgrmVersion = "14";
  return mark;
}
