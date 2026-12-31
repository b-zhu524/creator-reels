const TIMEOUT_MS = 10_000;

export type TextAnswer = { ok: boolean; status: number; text: string };

/**
 * Requests a URL of `platform` and reads the whole answer, whatever its status. Its errors can be shown to
 * the user. They leave out the original error, because that can contain the URL, and so the API key.
 */
export async function fetchText(url: URL | string, platform = "YouTube"): Promise<TextAnswer> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // The connection can also fail or time out here, after the answer has started.
    return { ok: response.ok, status: response.status, text: await response.text() };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error(`${platform} took too long to answer. Try again later`);
    }
    throw new Error(`Couldn't reach ${platform}. Check the internet connection, then try again`);
  }
}
