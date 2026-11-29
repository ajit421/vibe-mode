import { tidyTrackTitle } from '@/utils/format';

/**
 * Track titles by YouTube video id, looked up once per page through YouTube's
 * oEmbed (no key, no quota). Shared by the track list and the AI's view of the
 * player (src/components/RemoteControl.tsx), so neither asks twice. A failed
 * lookup (offline, a private video) stays failed until the page reloads.
 */
const lookups = new Map<string, Promise<string | null>>();
const known = new Map<string, string>();

/** The title if it has already been looked up, without asking. */
export const knownTitle = (videoId: string): string | undefined => known.get(videoId);

export function trackTitle(videoId: string): Promise<string | null> {
  let lookup = lookups.get(videoId);
  if (!lookup) {
    lookup = (async () => {
      try {
        const response = await fetch(
          `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`,
        );
        if (!response.ok) return null;
        const data: unknown = await response.json();
        const title = (data as { title?: unknown })?.title;
        if (typeof title !== 'string' || !title) return null;
        const tidy = tidyTrackTitle(title);
        known.set(videoId, tidy);
        return tidy;
      } catch {
        return null; // offline or blocked
      }
    })();
    lookups.set(videoId, lookup);
  }
  return lookup;
}
