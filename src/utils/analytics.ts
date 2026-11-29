import { newSyncKey, readRecord } from '@/sync/sync';

/*
 * Usage counts for the owner's admin page — the client half of
 * functions/api/{visit,listen,session}.ts. Signed-in visitors only: a browser
 * that isn't signed in with Google sends nothing at all, and every function
 * here does nothing for it. /privacy and the Account panel say so; keep them
 * true when adding anything here.
 *
 *  - `track(name, detail)` counts a feature use ('panel', 'Customize'). It
 *    only bumps a number in memory: the counts go out in a batch with the
 *    session report, so a click costs no request of its own.
 *  - The session report (`report()`) carries how long this tab has been
 *    open, on screen and playing music, and is sent with sendBeacon whenever
 *    the tab is hidden or closed (src/components/Analytics.tsx wires that).
 *  - Every report carries the device key, so the server can check the
 *    visitor is signed in and note the visit against their account. Never an
 *    IP, never the visitor's own text.
 *
 * Off in development too: `npm run dev` proxies /api to the live site.
 */

/** This browser's device key while it is signed in with Google; otherwise null. */
export function accountKey(): string | null {
  const record = readRecord();
  return record.key && record.account ? record.key : null;
}

/** True when this browser's use is counted: a production build, signed in. */
export const counting = (): boolean => import.meta.env.PROD && accountKey() !== null;

/* ── Page speed ─────────────────────────────────────────────────────────── */

/** Largest Contentful Paint, as the browser reports it (the last candidate wins). */
let lcpMs: number | null = null;
try {
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')) {
    new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) lcpMs = Math.round(last.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  }
} catch {
  /* no LCP in this browser (Safari before 18): load time alone is sent */
}

/** How long the page took to load, from the browser's own navigation timing; null until it has loaded. */
function loadMs(): number | null {
  const nav = typeof performance !== 'undefined' ? (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined) : undefined;
  return nav && nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null;
}

/**
 * What only the page knows (server/ua.ts reads the rest from the request):
 * Brave calls itself Chrome, and an iPad asking for desktop sites calls itself a Mac.
 */
export const hints = () => ({ brave: 'brave' in navigator, touch: navigator.maxTouchPoints > 1 });

const TAB_KEY = 'vibe-mode.tab';
let tab: string | null = null;

/**
 * Forgets this tab's id, so the next report starts a new visit. Called on every
 * sign-in and sign-out: a visit belongs to one account, and the server refuses to
 * move a visit row to another account (functions/api/session.ts).
 */
export function newTabId(): void {
  tab = null;
  try {
    sessionStorage.removeItem(TAB_KEY);
  } catch {
    /* storage blocked: the in-memory id above was all there was */
  }
}

/** A random id for this tab only, so its reports update one row instead of adding many. */
export function tabId(): string {
  if (tab) return tab;
  try {
    tab = sessionStorage.getItem(TAB_KEY);
    if (!tab) sessionStorage.setItem(TAB_KEY, (tab = newSyncKey()));
  } catch {
    tab = newSyncKey(); // storage blocked: one id for as long as the page lives
  }
  return tab;
}

/* ── Feature counts ─────────────────────────────────────────────────────── */

/** Names the server accepts: functions/api/session.ts. */
const NAME = /^[a-z][a-z0-9_]{0,31}$/;
/** More distinct counts than one report carries are kept for the next. */
const MAX_PER_REPORT = 60;
const counts = new Map<string, { name: string; detail: string; n: number }>();

/** Counts one use of a feature. Cheap and safe to call anywhere — never throws. */
export function track(name: string, detail = ''): void {
  if (!NAME.test(name) || !counting()) return;
  const short = detail.slice(0, 60);
  const key = `${name}\u0000${short}`;
  const entry = counts.get(key);
  if (entry) entry.n += 1;
  else counts.set(key, { name, detail: short, n: 1 });
}

/* ── Session timing ─────────────────────────────────────────────────────── */

const session = {
  start: Date.now(),
  visibleMs: 0,
  visibleSince: typeof document !== 'undefined' && document.visibilityState === 'visible' ? Date.now() : null,
  listenedMs: 0,
  playingSince: null as number | null,
  firstMode: null as string | null,
};

/** Called as the tab shows or hides. */
export function setVisible(visible: boolean, now = Date.now()): void {
  if (visible && session.visibleSince === null) session.visibleSince = now;
  if (!visible && session.visibleSince !== null) {
    session.visibleMs += now - session.visibleSince;
    session.visibleSince = null;
  }
}

/** Called as music starts or stops. */
export function setPlaying(playing: boolean, now = Date.now()): void {
  if (playing && session.playingSince === null) session.playingSince = now;
  if (!playing && session.playingSince !== null) {
    session.listenedMs += now - session.playingSince;
    session.playingSince = null;
  }
}

/** The first mode this tab showed — where visits land. */
export function noteMode(mode: string): void {
  session.firstMode ??= mode;
}

/** What a report says now: totals for the visit so far, and the counts since the last report. */
export function snapshot(now = Date.now()) {
  const events = [...counts.values()].slice(0, MAX_PER_REPORT);
  return {
    tab: tabId(),
    openMs: now - session.start,
    visibleMs: session.visibleMs + (session.visibleSince === null ? 0 : now - session.visibleSince),
    listenedMs: session.listenedMs + (session.playingSince === null ? 0 : now - session.playingSince),
    firstMode: session.firstMode,
    events,
    loadMs: loadMs(),
    lcpMs,
    key: accountKey(),
    ...hints(),
  };
}

/**
 * Sends the session report. sendBeacon, because it still goes out while the
 * tab is being hidden or closed, when an ordinary fetch is often cut off.
 */
export function report(): void {
  if (!counting()) return;
  const body = snapshot();
  const sent = navigator.sendBeacon?.('/api/session', new Blob([JSON.stringify(body)], { type: 'application/json' }));
  // Queued: these counts are on their way. Not queued: kept for the next report.
  if (sent) for (const event of body.events) counts.delete(`${event.name}\u0000${event.detail}`);
}
