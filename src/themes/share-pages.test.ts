import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from './index';
import type { VibeTheme } from '@/types/theme';

/*
 * Writes public/m/<mode>.html — the page behind every shared mode link
 * (`buildShareUrl` in utils/url.ts). Chat apps read a link's preview from the
 * HTML without running scripts, and `/?mode=` is always the same index.html,
 * so each built-in mode gets a tiny static page with its own title, line and
 * picture that forwards the visitor to `/?mode=<id>` (keeping `?playlist=`).
 *
 * These are file snapshots: a new mode's page is written on the next local
 * test run; after changing a mode's name or seo text, run `npm run share-pages`
 * to rewrite them. The picture is public/og/<id>.jpg (`npm run cards`), or the
 * site's own og.png until that mode has one.
 *
 * Absolute URLs, because preview crawlers resolve relative ones unreliably.
 */
const ORIGIN = 'https://vibe-mode.pages.dev';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function sharePage(theme: VibeTheme): string {
  const title = escape(theme.seo?.title ?? theme.name);
  const description = escape(theme.seo?.description ?? theme.description);
  const hasCard = existsSync(new URL(`../../public/og/${theme.id}.jpg`, import.meta.url));
  const image = hasCard ? `${ORIGIN}/og/${theme.id}.jpg` : `${ORIGIN}/og.png`;
  const app = `/?mode=${theme.id}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<meta name="description" content="${description}" />
<link rel="canonical" href="${ORIGIN}${app}" />
<meta name="theme-color" content="${theme.colors.background}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Vibe Mode" />
<meta property="og:url" content="${ORIGIN}/m/${theme.id}" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${description}" />
<meta property="og:image" content="${image}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${description}" />
<meta name="twitter:image" content="${image}" />
<script>
  var q = new URLSearchParams(location.search);
  q.set('mode', '${theme.id}');
  location.replace('/?' + q);
</script>
<noscript><meta http-equiv="refresh" content="0; url=${app}" /></noscript>
</head>
<body style="margin:0;background:${theme.colors.background};color:${theme.colors.text};font-family:system-ui,sans-serif">
<p style="padding:2rem"><a style="color:${theme.colors.primary}" href="${app}">Open ${escape(theme.name)} on Vibe Mode</a></p>
</body>
</html>
`;
}

describe('share pages (public/m/)', () => {
  for (const theme of THEMES) {
    it(`${theme.id} has an up-to-date preview page`, async () => {
      await expect(sharePage(theme)).toMatchFileSnapshot(`../../public/m/${theme.id}.html`);
    });
  }
});
