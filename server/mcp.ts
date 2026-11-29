import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { normaliseSource } from '../src/music/resolve';
import { safeImageUrl } from '../src/themes/backgrounds';
import { DATA_LIMIT, isOwner, memberForKey, type Env } from './lib';
import {
  BUILT_IN_MODES,
  COLOR_KEYS,
  EFFECT_KEYS,
  FONT_KEYS,
  ICON_KEYS,
  PREFERENCE_KEYS,
  ToolError,
  addMode,
  addPlaylist,
  asVibeData,
  moveMode,
  overview,
  removeMode,
  resetMode,
  restoreMode,
  setPreferences,
  updateMode,
  updatePlaylist,
  type VibeData,
} from './vibe';

/*
 * The Vibe Mode MCP server: tools an AI assistant (Claude, ChatGPT, Gemini…)
 * calls to change Vibe Mode for the person who connected it. Built fresh for
 * every request (stateless Streamable HTTP, see functions/mcp/[[path]].ts).
 *
 * Who is calling decides the tools:
 *  - a device key of a profile signed in with Google — the token an app got
 *    through OAuth at /mcp → that visitor's own
 *    modes, playlists, preferences, and the player in a tab they let the AI
 *    control (`memberForKey`: a key without a Google account gets nothing);
 *  - the owner key (MCP_ADMIN_TOKEN) → the site's defaults for everyone.
 */

export type Access = { kind: 'visitor'; profileId: string } | { kind: 'owner' };

/** Who an MCP link belongs to, or null. The owner key is compared in constant time. */
export async function accessFor(env: Env, secret: string): Promise<Access | null> {
  if (await isOwner(env, secret)) return { kind: 'owner' };
  // Visitors' tools are a signed-in (Google) feature, like the rest of the cloud.
  const who = await memberForKey(env, secret, { assistant: true });
  return who ? { kind: 'visitor', profileId: who.profileId } : null;
}

/** A tab counts as listening if it polled within this long (it polls every 4s, reports every 20s). */
const LISTENING_MS = 45_000;
const COMMAND_TTL_MS = 120_000;

const reply = (text: string, data?: unknown) => ({
  content: [{ type: 'text' as const, text: data === undefined ? text : `${text}\n\n${JSON.stringify(data, null, 2)}` }],
});
const problem = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] });

/** Runs a tool, turning a `ToolError` into an answer the assistant can act on. */
const guard =
  <A,>(run: (args: A) => Promise<ReturnType<typeof reply>>) =>
  async (args: A) => {
    try {
      return await run(args);
    } catch (error) {
      if (error instanceof ToolError) return problem(error.message);
      throw error;
    }
  };

const modeId = z.string().regex(/^[a-z0-9-]{1,60}$/).describe('A mode id, as listed by get_my_vibe (e.g. "metro", "my-ab12cd34").');

/** What control_player can ask the tab to do — src/components/RemoteControl.tsx runs them. */
const PLAYER_ACTIONS = [
  'play', 'pause', 'next', 'previous', 'mute', 'unmute', 'set_volume', 'switch_mode', 'select_playlist',
  'play_track', 'shuffle_on', 'shuffle_off', 'repeat_on', 'repeat_off', 'sleep', 'stop_demo',
  'seek', 'retry',
] as const;
/** Actions only a tab that reports `v: 2` runs (src/components/RemoteControl.tsx); an older tab ignores them. */
const V2_ACTIONS = new Set<string>(['seek', 'retry']);
/** The actions a tab from before demo mode understands; the rest need a reloaded tab. */
const OLD_ACTIONS = new Set<string>(PLAYER_ACTIONS.slice(0, 9));

export function buildServer(env: Env, access: Access): McpServer {
  const server = new McpServer(
    { name: 'vibe-mode', version: '1.0.0' },
    {
      instructions:
        access.kind === 'owner'
          ? 'Owner access to Vibe Mode (vibe-mode.pages.dev): change the default playlists, backgrounds and posters every visitor sees.'
          : 'Vibe Mode (vibe-mode.pages.dev) turns the site into a place — metro, train, office… — with its own look and YouTube playlists. ' +
            'Call get_my_vibe first. You can change everything the person can in Customize and Settings. ' +
            'Changes to modes reach the person’s open tab when they return to it or reload. ' +
            'To just play something — "play this playlist", "play the song Tum Dil Ki Dhadkan Mein" — use play_now: it plays in demo mode ' +
            'and never changes their saved playlists. Only use add_playlist when they ask to save, add or create a playlist. ' +
            'For a song or artist by name, find its YouTube link with your own web search first, then pass the link. ' +
            'The player tools need a tab with "Let AI control this tab" switched on (Account panel).',
    },
  );
  if (access.kind === 'owner') registerOwnerTools(server, env);
  else registerVisitorTools(server, env, access.profileId);
  return server;
}

function registerVisitorTools(server: McpServer, env: Env, profileId: string) {
  const load = async (): Promise<VibeData> => {
    const row = await env.DB.prepare('SELECT data FROM profiles WHERE id = ?').bind(profileId).first<{ data: string }>();
    if (!row) throw new ToolError('This person’s cloud copy is gone (deleted). Ask them to sign in again and reconnect from the Account panel.');
    return asVibeData(JSON.parse(row.data));
  };
  /** Load, change, save. A new version makes the open tab pick the change up. */
  // shortcut: read-modify-write without a lock; two tool calls in the same instant can lose one. Add a version check if assistants start running tools in parallel.
  const change = async <T,>(edit: (data: VibeData) => T): Promise<T> => {
    const data = await load();
    const result = edit(data);
    const json = JSON.stringify(data);
    // Bytes, as DATA_LIMIT is and as /api/profile measures: `.length` counts
    // UTF-16 units, so Hindi or emoji text could pass here and then make every
    // later browser save of the same data fail with 413.
    if (new TextEncoder().encode(json).length > DATA_LIMIT) throw new ToolError('That would make the saved data too large.');
    await env.DB.prepare('UPDATE profiles SET data = ?, version = ? WHERE id = ?').bind(json, Date.now(), profileId).run();
    return result;
  };
  const dropUpload = (mode: string) =>
    env.DB.prepare('DELETE FROM uploads WHERE profile_id = ? AND mode_id = ?').bind(profileId, mode).run();

  server.registerTool(
    'get_my_vibe',
    {
      title: 'Get my modes and playlists',
      description: 'Every mode (built-in and the person’s own), with names, visibility, pictures and playlists, plus preferences.',
      annotations: { readOnlyHint: true },
    },
    guard(async () => reply('Current Vibe Mode setup:', overview(await load()))),
  );

  server.registerTool(
    'update_mode',
    {
      title: 'Change a mode',
      description:
        'Change anything about a mode, as the Customize panel can: name, short name, status line, description, quotes, ' +
        'ticker, stats panel and status bar lines, colours, atmosphere layers, icon, heading font, picture, and whether it is hidden. ' +
        'Only the fields given change.',
      inputSchema: {
        mode: modeId,
        name: z.string().max(40).optional(),
        shortName: z.string().max(18).optional().describe('Short name for the top bar.'),
        statusLine: z.string().max(48).optional().describe('The small line above the name.'),
        description: z.string().max(140).optional(),
        quotes: z.array(z.string().max(200)).max(40).optional().describe('Replaces all quotes.'),
        ticker: z.array(z.string().max(120)).max(20).optional().describe('Replaces the scrolling ticker lines.'),
        stats: z.array(z.string().max(64)).max(12).optional().describe('Stats panel, "Label: value" lines. Replaces all.'),
        statusBar: z.array(z.string().max(64)).max(8).optional().describe('Status bar, "Label: value" lines. Replaces all.'),
        colors: z
          // partialRecord: zod 4's `record` with enum keys demands every key.
          .partialRecord(z.enum(COLOR_KEYS), z.string().regex(/^#[0-9a-fA-F]{6}$/))
          .optional()
          .describe('Any of: ' + COLOR_KEYS.join(', ') + ' as "#rrggbb".'),
        effects: z
          .partialRecord(z.enum(EFFECT_KEYS), z.boolean())
          .optional()
          .describe('Atmosphere layers on/off: ' + EFFECT_KEYS.join(', ') + '. Ones not named keep their setting.'),
        icon: z.enum(ICON_KEYS).optional(),
        headingFont: z.enum(FONT_KEYS).optional().describe('grotesk, inter, mono (IBM Plex Mono), serif or system.'),
        hidden: z.boolean().optional().describe('Hide from (or show in) the mode picker.'),
        picture: z.string().optional().describe('An https:// image or video link, "none" for a colour gradient, or "default".'),
      },
    },
    guard(async ({ mode, ...patch }) => {
      const { dropUpload: drop } = await change((data) => updateMode(data, mode, patch));
      if (drop) await dropUpload(mode);
      return reply(`Updated ${mode}.`);
    }),
  );

  server.registerTool(
    'add_mode',
    {
      title: 'Add a mode',
      description:
        'Make a new mode as a copy of an existing one (its look and playlists), or blank: only its colours and fonts, ' +
        'no picture, words or playlists. Then fill it in with update_mode and add_playlist.',
      inputSchema: {
        copyOf: modeId,
        name: z.string().max(40).optional(),
        blank: z.boolean().optional().describe('Start empty instead of copying.'),
      },
    },
    guard(async ({ copyOf, name, blank }) => {
      const id = await change((data) => addMode(data, copyOf, name, blank === true));
      return reply(`Added mode ${id}.`, { id });
    }),
  );

  server.registerTool(
    'remove_mode',
    {
      title: 'Remove a mode',
      description: 'Built-in modes go to the bin (restore_mode brings them back); the person’s own modes are deleted.',
      inputSchema: { mode: modeId },
      annotations: { destructiveHint: true },
    },
    guard(async ({ mode }) => {
      const how = await change((data) => removeMode(data, mode));
      if (how === 'removed') await dropUpload(mode);
      return reply(how === 'binned' ? `${mode} is in the bin; restore_mode brings it back.` : `${mode} was deleted.`);
    }),
  );

  server.registerTool(
    'restore_mode',
    {
      title: 'Restore a mode',
      description: 'Bring back a built-in mode from the bin, and show it in the picker.',
      inputSchema: { mode: modeId },
    },
    guard(async ({ mode }) => {
      await change((data) => restoreMode(data, mode));
      return reply(`${mode} is back.`);
    }),
  );

  server.registerTool(
    'reset_mode',
    {
      title: 'Reset a mode',
      description: 'Undo every change to a mode, picture included, so it looks as it shipped. Its playlists are kept.',
      inputSchema: { mode: modeId },
      annotations: { destructiveHint: true },
    },
    guard(async ({ mode }) => {
      await change((data) => resetMode(data, mode));
      await dropUpload(mode);
      return reply(`${mode} is back to how it shipped.`);
    }),
  );

  server.registerTool(
    'move_mode',
    {
      title: 'Reorder modes',
      description: 'Move a mode to a position in the picker (1 = first). The number keys 1-9 follow this order.',
      inputSchema: { mode: modeId, position: z.number().int().min(1).max(100) },
    },
    guard(async ({ mode, position }) => {
      await change((data) => moveMode(data, mode, position));
      return reply(`Moved ${mode} to position ${position}.`);
    }),
  );

  server.registerTool(
    'add_playlist',
    {
      title: 'Add a playlist',
      description:
        'Save a new playlist in a mode: a YouTube playlist, or one or more videos (comma-separated). ' +
        'Only when the person asks to save, add or create one — to just play something, use play_now.',
      inputSchema: {
        mode: modeId,
        name: z.string().max(60),
        link: z.string().describe('A YouTube playlist link or id, or video links/ids separated by commas.'),
      },
    },
    guard(async ({ mode, name, link }) => {
      const id = await change((data) => addPlaylist(data, mode, name, link));
      return reply(`Added playlist ${id} to ${mode}.`, { id });
    }),
  );

  server.registerTool(
    'update_playlist',
    {
      title: 'Change or remove a playlist',
      description:
        'Rename, relink, remove or restore a playlist in a mode. An empty link sends a built-in playlist back to the site’s default; ' +
        'restore brings back a built-in playlist that was removed (get_my_vibe lists them under removedPlaylists).',
      inputSchema: {
        mode: modeId,
        playlist: z.string().describe('Playlist id from get_my_vibe.'),
        name: z.string().max(60).optional(),
        link: z.string().optional(),
        remove: z.boolean().optional(),
        restore: z.boolean().optional(),
      },
      annotations: { destructiveHint: true },
    },
    guard(async ({ mode, playlist, ...patch }) => {
      await change((data) => updatePlaylist(data, mode, playlist, patch));
      return reply(
        patch.remove ? `Removed ${playlist} from ${mode}.` : patch.restore ? `Restored ${playlist} in ${mode}.` : `Updated ${playlist}.`,
      );
    }),
  );

  server.registerTool(
    'set_preferences',
    {
      title: 'Change preferences',
      description: 'Turn site preferences on or off: motion (animations), ambient (atmosphere layers), clock, hud (status readouts), quotes.',
      inputSchema: Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, z.boolean().optional()])) as Record<
        (typeof PREFERENCE_KEYS)[number],
        z.ZodOptional<z.ZodBoolean>
      >,
    },
    guard(async (preferences) => {
      await change((data) => setPreferences(data, preferences));
      return reply('Preferences saved.');
    }),
  );

  /* ── The player in an open tab ───────────────────────────────────────── */

  const listening = async () => {
    const row = await env.DB.prepare('SELECT state, seen_at FROM remote_state WHERE profile_id = ?')
      .bind(profileId)
      .first<{ state: string; seen_at: number }>();
    if (!row || Date.now() - row.seen_at >= LISTENING_MS) return null;
    // An object or nothing: rows from before /api/remote checked the shape may hold null.
    const state: unknown = JSON.parse(row.state);
    return state && typeof state === 'object' && !Array.isArray(state) ? (state as Record<string, unknown>) : null;
  };
  const NOT_LISTENING =
    'No Vibe Mode tab is listening. Ask the person to open vibe-mode.pages.dev, sign in, and switch on "Let AI control this tab" in the Account panel.';

  /**
   * A tab loaded before demo mode shipped takes commands off the queue but
   * ignores the ones it doesn't know — play_now included — so the assistant
   * said "now playing" while the old playlist went on. Such a tab's report has
   * no `demo` field (src/components/RemoteControl.tsx sends it, null or not).
   */
  const isOutdated = (state: Record<string, unknown>) => !('demo' in state);
  const OUTDATED =
    'The Vibe Mode tab is running an older version of the site that can’t do this. ' +
    'Ask the person to reload the Vibe Mode tab (and switch "Let AI control this tab" on again if it is off), then try again.';

  /** Queues a command for the listening tab, which runs it on its next poll (every ~4 s). */
  const queue = async (action: string, value: string | null) => {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM remote_commands WHERE profile_id = ? AND created_at < ?').bind(profileId, now - COMMAND_TTL_MS),
      env.DB.prepare('INSERT INTO remote_commands (profile_id, action, value, created_at) VALUES (?, ?, ?, ?)').bind(
        profileId,
        action,
        value,
        now,
      ),
    ]);
  };

  server.registerTool(
    'player_status',
    {
      title: 'What’s playing',
      description:
        'The mode, playlist (or demo), track, play state, volume, shuffle, repeat and sleep timer of the tab the person lets the AI control, ' +
        'plus "tracks": the titles of the playlist’s first 40 tracks in order (number = position + 1; null until the tab has looked it up), for play_track.',
      annotations: { readOnlyHint: true },
    },
    guard(async () => {
      const state = await listening();
      return state ? reply('The listening tab reports:', state) : problem(NOT_LISTENING);
    }),
  );

  server.registerTool(
    'my_listening',
    {
      title: 'My listening history',
      description:
        'The person’s own listening over the last days (default 30, at most 90): minutes per song, mode, playlist and day; ' +
        'the hours they usually listen (UTC — convert to their time zone); and what happened while listening — pauses, skips ' +
        'and the songs they skipped, buffering stalls, going offline, player errors, shuffle and repeat. Recorded only while ' +
        'they are signed in. Use it for personal suggestions: more like the songs and playlists they play most, swapping out ' +
        'songs they keep skipping, a mode that fits their usual hours, the sleep timer for late listening, or checking the ' +
        'connection when stalls are frequent. Read-only.',
      inputSchema: { days: z.number().int().min(1).max(90).optional().describe('How many days back, today included (default 30).') },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ days = 30 }: { days?: number }) => {
      const history = await listeningHistory(env, profileId, days);
      return history
        ? reply(`Listening history for the last ${days} day(s). Hours are UTC; minutes are rounded.`, history)
        : reply(
            `No listening recorded in the last ${days} day(s). Listening is only recorded while the person is signed in on vibe-mode.pages.dev and music plays.`,
          );
    }),
  );

  server.registerTool(
    'control_player',
    {
      title: 'Control the player',
      description:
        'Send a command to the listening tab: play, pause, next, previous, mute, unmute, set_volume (value 0-100), ' +
        'switch_mode (value = mode id), select_playlist (value = playlist id in the current mode, ends a demo), ' +
        'play_track (value = track number in the playlist, 1 = first), shuffle_on, shuffle_off, repeat_on, repeat_off, ' +
        'sleep (value = minutes until the music stops, 0 = off), stop_demo (back to the saved playlist), ' +
        'seek (value = "+30" or "-15" to move by seconds, or "90" to jump to 1:30), retry (after a player error). ' +
        'To play a song from the playlist by name, find its number in player_status "tracks" and use play_track. Applied within ~4 seconds.',
      inputSchema: {
        action: z.enum(PLAYER_ACTIONS),
        value: z.string().max(60).optional(),
      },
    },
    guard(async ({ action, value }) => {
      const state = await listening();
      if (!state) return problem(NOT_LISTENING);
      if (!OLD_ACTIONS.has(action) && isOutdated(state)) return problem(OUTDATED);
      if (V2_ACTIONS.has(action) && state.v !== 2) return problem(OUTDATED);
      if (action === 'seek' && !/^[+-]?\d{1,5}$/.test(value ?? '')) throw new ToolError('seek needs seconds: "+30", "-15", or "90" for 1:30.');
      if (action === 'set_volume' && !/^\d{1,3}$/.test(value ?? '')) throw new ToolError('set_volume needs a value from 0 to 100.');
      if (action === 'play_track' && !/^\d{1,4}$/.test(value ?? '')) throw new ToolError('play_track needs a track number (1 = first).');
      if (action === 'sleep' && !/^\d{1,3}$/.test(value ?? '')) throw new ToolError('sleep needs minutes (0 turns the timer off).');
      if ((action === 'switch_mode' || action === 'select_playlist') && !value) throw new ToolError(`${action} needs a value.`);
      await queue(action, value ?? null);
      return reply(`Sent "${action}${value ? ` ${value}` : ''}". The tab applies it within a few seconds; player_status shows the result.`);
    }),
  );

  server.registerTool(
    'play_now',
    {
      title: 'Play something now (demo mode)',
      description:
        'Play any YouTube playlist, video or set of videos right away in the listening tab, in demo mode: it plays instead of ' +
        'the current playlist and does NOT change any saved playlist. Use it for "play this playlist", "play <song name>", ' +
        '"try this". For a song or artist by name, find its YouTube video link with your web search first. ' +
        'It starts within ~4 seconds; check with player_status (its "demo" field names what is playing) before telling the person it is on. ' +
        'Picking a saved playlist or control_player stop_demo ends the demo; the person can also press "Save" to keep it ' +
        '(or you can, with add_playlist).',
      inputSchema: {
        link: z.string().max(2000).describe('A YouTube playlist link or id, a video link or id, or several video links separated by commas.'),
        name: z.string().max(60).optional().describe('What to call it on screen, e.g. the song title.'),
      },
    },
    guard(async ({ link, name }) => {
      const state = await listening();
      if (!state) return problem(NOT_LISTENING);
      if (isOutdated(state)) return problem(OUTDATED);
      const source = normaliseSource(link);
      if (!source) throw new ToolError('That isn’t a YouTube playlist or video link (or id). Use a link with "list=" or "v=".');
      const label = name?.trim().slice(0, 60) || 'Demo';
      await queue('play_now', JSON.stringify({ source, name: label }));
      return reply(`Playing "${label}" in demo mode within a few seconds. Saved playlists are unchanged.`);
    }),
  );
}

/** What a visit's feature list says about listening (src/components/Analytics.tsx, PlayerProvider.tsx). */
const LISTENING_EVENTS = [
  'song_start',
  'pause',
  'skip',
  'skipped_song',
  'buffering',
  'offline',
  'player_error',
  'shuffle',
  'repeat',
  'mute',
  'mode',
  'playlist',
  'demo',
] as const;

const minutes = (ms: number) => Math.round(ms / 6_000) / 10;

/**
 * One person's listening, for `my_listening`: their own rows only — minutes from
 * profile_listens, habits from their visits (sessions, kept 90 days). Null when
 * there is nothing yet.
 */
export async function listeningHistory(env: Env, profileId: string, days: number) {
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const total = 'ROUND(SUM(ms) / 60000.0, 1) AS minutes';
  const [songs, modes, playlists, perDay, visits] = await env.DB.batch([
    env.DB.prepare(
      `SELECT track AS song, MAX(mode_name) AS mode, ${total} FROM profile_listens
       WHERE profile_id = ?1 AND day >= ?2 AND track <> '' GROUP BY track ORDER BY SUM(ms) DESC LIMIT 25`,
    ).bind(profileId, since),
    env.DB.prepare(
      `SELECT mode, MAX(mode_name) AS name, ${total} FROM profile_listens
       WHERE profile_id = ?1 AND day >= ?2 GROUP BY mode ORDER BY SUM(ms) DESC LIMIT 20`,
    ).bind(profileId, since),
    env.DB.prepare(
      `SELECT playlist, MAX(playlist_name) AS name, MAX(mode_name) AS mode, ${total} FROM profile_listens
       WHERE profile_id = ?1 AND day >= ?2 AND playlist <> '' GROUP BY playlist ORDER BY SUM(ms) DESC LIMIT 20`,
    ).bind(profileId, since),
    env.DB.prepare(
      `SELECT day, ${total} FROM profile_listens WHERE profile_id = ?1 AND day >= ?2 GROUP BY day ORDER BY day DESC`,
    ).bind(profileId, since),
    env.DB.prepare(
      `SELECT started_at, listened_ms, events FROM sessions
       WHERE profile_id = ?1 AND day >= ?2 ORDER BY started_at DESC LIMIT 1000`,
    ).bind(profileId, since),
  ]);
  const visitRows = visits.results as { started_at: number; listened_ms: number; events: string | null }[];
  if (!songs.results.length && !perDay.results.length && !visitRows.length) return null;

  // When they listen: minutes by the hour (UTC) each visit began.
  const byHour = new Map<number, number>();
  // What happened while listening, summed over their visits.
  const events = new Map<string, { total: number; details: Map<string, number> }>();
  for (const visit of visitRows) {
    if (visit.listened_ms > 0) {
      const hour = new Date(visit.started_at).getUTCHours();
      byHour.set(hour, (byHour.get(hour) ?? 0) + visit.listened_ms);
    }
    let uses: unknown;
    try {
      uses = JSON.parse(visit.events ?? '[]');
    } catch {
      continue; // an unreadable list counts as none
    }
    if (!Array.isArray(uses)) continue;
    for (const use of uses) {
      if (!use || typeof use.name !== 'string' || typeof use.n !== 'number') continue;
      if (!(LISTENING_EVENTS as readonly string[]).includes(use.name)) continue;
      const entry = events.get(use.name) ?? { total: 0, details: new Map<string, number>() };
      entry.total += use.n;
      if (typeof use.detail === 'string' && use.detail) entry.details.set(use.detail, (entry.details.get(use.detail) ?? 0) + use.n);
      events.set(use.name, entry);
    }
  }
  const top = (details: Map<string, number>, limit: number) =>
    Object.fromEntries([...details].sort((a, b) => b[1] - a[1]).slice(0, limit));

  return {
    totalMinutes: Math.round((perDay.results as { minutes: number }[]).reduce((sum, row) => sum + row.minutes, 0) * 10) / 10,
    visits: visitRows.length,
    topSongs: songs.results,
    modes: modes.results,
    playlists: playlists.results,
    minutesPerDay: perDay.results,
    listeningHoursUtc: Object.fromEntries(
      [...byHour].sort((a, b) => a[0] - b[0]).map(([hour, ms]) => [`${String(hour).padStart(2, '0')}:00`, minutes(ms)]),
    ),
    whileListening: Object.fromEntries(
      [...events].map(([name, entry]) => [name, entry.details.size ? { total: entry.total, by: top(entry.details, 15) } : entry.total]),
    ),
  };
}

function registerOwnerTools(server: McpServer, env: Env) {
  const kind = z.enum(['playlist', 'image', 'poster']);

  server.registerTool(
    'list_site_defaults',
    {
      title: 'List site defaults',
      description: 'Every default row: which YouTube source each built-in playlist plays, and each mode’s background and poster.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { results } = await env.DB.prepare('SELECT kind, id, value FROM defaults ORDER BY kind, id').all();
      return reply(`Built-in modes: ${BUILT_IN_MODES.join(', ')}.`, results);
    },
  );

  server.registerTool(
    'set_site_default',
    {
      title: 'Set a site default',
      description:
        'Change what every visitor gets. kind "playlist": id = playlist id, value = YouTube playlist link/id or video ids. ' +
        'kind "image"/"poster": id = mode id, value = /backgrounds/… path or https:// link.',
      inputSchema: { kind, id: z.string().regex(/^[a-z0-9-]{1,60}$/), value: z.string().min(1).max(2000) },
      annotations: { destructiveHint: true },
    },
    guard(async ({ kind: k, id, value }) => {
      const checked = k === 'playlist' ? normaliseSource(value) : safeImageUrl(value.trim());
      if (!checked) {
        throw new ToolError(k === 'playlist' ? 'Not a YouTube playlist or video link/id.' : 'Not an https:// link or /path.');
      }
      await env.DB.prepare('INSERT OR REPLACE INTO defaults (kind, id, value) VALUES (?, ?, ?)').bind(k, id, checked).run();
      return reply(`Set ${k} "${id}". Visitors get it on their next page load.`);
    }),
  );

  server.registerTool(
    'delete_site_default',
    {
      title: 'Delete a site default',
      description: 'Remove a default row: the playlist shows "not set up yet", or the mode falls back to its colour gradient.',
      inputSchema: { kind, id: z.string() },
      annotations: { destructiveHint: true },
    },
    async ({ kind: k, id }) => {
      const result = await env.DB.prepare('DELETE FROM defaults WHERE kind = ? AND id = ?').bind(k, id).run();
      return result.meta.changes ? reply(`Deleted ${k} "${id}".`) : problem(`There is no ${k} "${id}".`);
    },
  );
}
