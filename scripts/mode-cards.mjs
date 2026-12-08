/**
 * Writes public/og/<mode>.jpg — the 1200×630 picture chat apps show for a
 * shared mode link (public/m/<mode>.html). It is a screenshot of the real
 * mode, taken with a locally installed Chrome or Edge, so there is no
 * dependency to add (set CHROME=/path/to/browser if it isn't found).
 *
 *   npm run cards                               # from the live site
 *   npm run cards -- http://localhost:8788      # from `npm run preview:cf`
 *
 * Modes with no picture in the D1 defaults yet are skipped: a bare gradient
 * over "playlist not set up" makes a poor first impression in a chat. Run
 * `npm run share-pages` afterwards so the pages point at the new cards.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = resolve(HERE, '../public/m');
const OUT = resolve(HERE, '../public/og');
const BASE = (process.argv[2] ?? 'https://vibe-mode.pages.dev').replace(/\/$/, '');

const CANDIDATES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const browser = CANDIDATES.find((path) => existsSync(path));
if (!browser) {
  console.error('No Chrome or Edge found. Set CHROME=/path/to/browser and run again.');
  process.exit(1);
}

const ids = readdirSync(PAGES)
  .filter((file) => file.endsWith('.html'))
  .map((file) => file.slice(0, -'.html'.length));
const config = await fetch(`${BASE}/api/config`).then((response) => response.json());
const pictured = new Set(Object.keys(config.images ?? {}));

mkdirSync(OUT, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'vibe-cards-'));
try {
  for (const id of ids) {
    if (!pictured.has(id)) {
      console.log(`skip  ${id} — no picture in the defaults yet`);
      continue;
    }
    // Headless Chrome picks the format from the extension, and wants ".jpeg".
    const shot = join(scratch, `${id}.jpeg`);
    execFileSync(browser, [
      '--headless=new',
      '--hide-scrollbars',
      '--mute-audio',
      // Time for the picture, fonts and first track title to arrive.
      '--virtual-time-budget=15000',
      `--user-data-dir=${join(scratch, 'profile')}`, // fresh: no saved mode, not signed in
      '--window-size=1200,630',
      `--screenshot=${shot}`,
      `${BASE}/?mode=${id}`,
    ], { stdio: 'ignore' });
    copyFileSync(shot, join(OUT, `${id}.jpg`));
    console.log(`wrote public/og/${id}.jpg`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
