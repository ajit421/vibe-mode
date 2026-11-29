import { isKey, overBudget, overLimit, memberForKey, ownKind, readText, type Handler } from '../../server/lib';
import { classify, countryOf } from '../../server/ua';

// One tab's visit, reported by src/components/Analytics.tsx with
// navigator.sendBeacon whenever the tab is hidden or closed: how long it has
// been open, on screen and playing music, plus the features used since the
// last report (migrations/0007_sessions.sql), and how fast the page loaded
// (0012_insights.sql). Signed-in visitors only: the report carries the
// browser's device key, and one without a known signed-in key is dropped
// before anything is written. The visit is noted against the profile, with
// the features used in it, for the admin page's per-account history
// (0009_account_activity.sql). Never an IP.
//
// Times are totals for the visit so far and only ever grow, so a repeated
// report changes nothing and a lost one is made good by the next. Feature
// counts are deltas: a lost report loses those few clicks, nothing more.

const DAY_MS = 86_400_000;
/** No visit is counted as longer than this: a tab left open for a month is still one week. */
const MAX_MS = 7 * DAY_MS;
const MAX_EVENTS = 60;
const EVENT_NAME = /^[a-z][a-z0-9_]{0,31}$/;
/** Sessions are kept this long. */
const KEEP_DAYS = 90;
/**
 * Site-wide daily totals (listen_daily, events_daily) are kept this long. Their keys
 * include free text (song titles, details), so without an end they would grow with
 * whatever clients send; the admin page reads 30 days.
 */
const KEEP_TOTALS_DAYS = 400;
/** D1 rows one account's reports may write per 10 minutes: a busy real tab writes a few dozen. */
const WRITE_BUDGET = 300;
const SWEEP_ODDS = 0.05;
/** Distinct features kept per visit. */
const MAX_VISIT_EVENTS = 100;

interface Use {
  name: string;
  detail: string;
  n: number;
}

const ms = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), MAX_MS)) : 0;

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

export const onRequestPost: Handler = async ({ env, request }) => {
  if (overLimit(request, 'session', 150, 10 * 60_000)) return new Response(null, { status: 204 }); // dropped quietly
  let body: Record<string, unknown>;
  try {
    body = JSON.parse((await readText(request, 8_000)) ?? '');
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!body || typeof body !== 'object' || !isKey(body.tab as string)) return new Response(null, { status: 400 });

  // The key first: a guest's report costs one lookup and nothing else.
  const who = typeof body.key === 'string' ? await memberForKey(env, body.key) : null;
  if (!who) return new Response(null, { status: 204 }); // not signed in: nothing is kept
  const client = classify(request.headers.get('User-Agent'), { brave: body.brave === true, touch: body.touch === true });
  if (client.device === 'bot') return new Response(null, { status: 204 });

  const now = Date.now();
  const open = ms(body.openMs);
  // On screen and listening can't exceed the time the tab was open.
  const visible = Math.min(ms(body.visibleMs), open);
  const listened = Math.min(ms(body.listenedMs), open);
  const started = now - open;
  const firstMode = typeof body.firstMode === 'string' ? ownKind(body.firstMode.slice(0, 60)) : null;
  // Page speed (migrations/0012_insights.sql): a load past two minutes is a
  // measuring glitch, not a slow page.
  const speed = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 120_000 ? Math.round(value) : null;
  const loadMs = speed(body.loadMs);
  const lcpMs = speed(body.lcpMs);

  // One entry per (name, detail): the browser already sends them that way, and
  // each entry is one events_daily write, so repeats must not multiply writes.
  const report = new Map<string, Use>();
  for (const event of (Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS) : []) as Record<string, unknown>[]) {
    if (typeof event?.name !== 'string' || !EVENT_NAME.test(event.name)) continue;
    const n = typeof event.n === 'number' && Number.isInteger(event.n) ? Math.min(Math.max(event.n, 1), 10_000) : 1;
    const detail = typeof event.detail === 'string' ? ownKind(event.detail.trim().slice(0, 60)) : '';
    const key = `${event.name}\u0000${detail}`;
    const known = report.get(key);
    if (known) known.n = Math.min(known.n + n, 10_000);
    else report.set(key, { name: event.name, detail, n });
  }
  const uses = [...report.values()];

  // The rows this report writes, against the account's budget: D1's daily write
  // quota is shared by the whole site, and one account must not be able to use it up.
  if (overBudget(`session|${who.profileId}`, 1 + uses.length, WRITE_BUDGET, 10 * 60_000, now)) {
    return new Response(null, { status: 204 }); // dropped quietly: a few uncounted clicks
  }

  // The visit keeps its own list of features used: this report's added to
  // what earlier reports from the same tab said.
  const before = await env.DB.prepare('SELECT events FROM sessions WHERE tab = ? AND profile_id = ?')
    .bind(body.tab, who.profileId)
    .first<string | null>('events');
  const merged = new Map<string, Use>();
  for (const use of [...parseUses(before), ...uses]) {
    const key = `${use.name}\u0000${use.detail}`;
    const known = merged.get(key);
    if (known) known.n += use.n;
    else if (merged.size < MAX_VISIT_EVENTS) merged.set(key, { ...use });
  }
  const visitUses = JSON.stringify([...merged.values()]);

  const writes = [
    env.DB.prepare(
      `INSERT INTO sessions (tab, day, started_at, last_at, open_ms, visible_ms, listened_ms, first_mode,
         browser, os, device, country, profile_id, events, load_ms, lcp_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (tab) DO UPDATE SET last_at = excluded.last_at,
         open_ms = MAX(open_ms, excluded.open_ms),
         visible_ms = MAX(visible_ms, excluded.visible_ms),
         listened_ms = MAX(listened_ms, excluded.listened_ms),
         events = excluded.events,
         load_ms = COALESCE(load_ms, excluded.load_ms),
         lcp_ms = COALESCE(lcp_ms, excluded.lcp_ms)
       -- A visit stays with the account it began under: a tab reused after a
       -- switch of account, or after "Delete my cloud copy" unlinked it, must not
       -- carry that visit over to whoever reports next. (The browser also starts a
       -- new tab id on every sign-in and sign-out.)
       WHERE sessions.profile_id = excluded.profile_id`,
    ).bind(
      body.tab,
      dayOf(started),
      started,
      now,
      open,
      visible,
      listened,
      firstMode,
      client.browser,
      client.os,
      client.device,
      countryOf(request),
      who.profileId,
      visitUses,
      loadMs,
      lcpMs,
    ),
  ];

  const today = dayOf(now);
  for (const use of uses) {
    writes.push(
      env.DB.prepare(
        `INSERT INTO events_daily (day, name, detail, count) VALUES (?, ?, ?, ?)
         ON CONFLICT (day, name, detail) DO UPDATE SET count = count + excluded.count`,
      ).bind(today, use.name, use.detail, use.n),
    );
  }

  if (Math.random() < SWEEP_ODDS) {
    writes.push(
      env.DB.prepare('DELETE FROM sessions WHERE day < ?').bind(dayOf(now - KEEP_DAYS * DAY_MS)),
      env.DB.prepare('DELETE FROM events_daily WHERE day < ?').bind(dayOf(now - KEEP_TOTALS_DAYS * DAY_MS)),
      env.DB.prepare('DELETE FROM listen_daily WHERE day < ?').bind(dayOf(now - KEEP_TOTALS_DAYS * DAY_MS)),
    );
  }
  await env.DB.batch(writes);
  return new Response(null, { status: 204 });
};

/** A visit's stored feature list; anything unreadable counts as none. */
function parseUses(text: string | null): Use[] {
  try {
    const list = JSON.parse(text ?? '[]');
    return Array.isArray(list)
      ? list.filter((use): use is Use => typeof use?.name === 'string' && typeof use?.n === 'number')
      : [];
  } catch {
    return [];
  }
}
