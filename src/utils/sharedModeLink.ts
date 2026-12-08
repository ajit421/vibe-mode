import type { SharedMode } from '@/state/vibe-context';

/*
 * A listener's own mode as a link: the same `SharedMode` as the "Share as a
 * file" download, gzipped into the URL's #fragment. The fragment never reaches
 * the server, so the mode travels friend to friend without being stored
 * anywhere, and the receiving tab adds it through `importSettings` — sanitised,
 * always as a *new* mode, never over one of theirs.
 *
 * The uploaded picture is left out: a still is up to ~1.5 MB, far past what a
 * chat app will carry in a link. The mode arrives with its base mode's picture.
 */

const PREFIX = '#add=';
/** Longest fragment we'll try to read — a full mode is a few KB once gzipped. */
const MAX_LINK = 32_000;
/** And the most JSON it may unpack to. Real modes are far smaller. */
const MAX_JSON = 200_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const pipe = (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(stream));

/** `https://site/#add=…` for one of the listener's own modes, picture left out. */
export async function sharedModeLink(mode: SharedMode, origin = window.location.origin): Promise<string> {
  const { upload: _picture, ...rest } = mode;
  const json = new TextEncoder().encode(JSON.stringify(rest));
  const zipped = new Uint8Array(await pipe(json, new CompressionStream('gzip')).arrayBuffer());
  return `${origin}/${PREFIX}${toBase64Url(zipped)}`;
}

/**
 * The shared mode in a `#add=…` fragment, or `undefined` when the fragment is
 * something else and `null` when it is a broken or oversized one. Untrusted:
 * the caller hands it to `importSettings`, which sanitises every field.
 */
export async function readSharedModeLink(hash: string): Promise<unknown> {
  if (!hash.startsWith(PREFIX)) return undefined;
  const text = hash.slice(PREFIX.length);
  if (!text || text.length > MAX_LINK) return null;
  try {
    // shortcut: unpacks fully before the size check — a 32 KB gzip bomb tops out
    // around 30 MB, survivable for one tab; stream with a cap if MAX_LINK grows.
    const json = await pipe(fromBase64Url(text), new DecompressionStream('gzip')).text();
    return json.length > MAX_JSON ? null : (JSON.parse(json) as unknown);
  } catch {
    return null;
  }
}
