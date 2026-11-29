import { PLAYLISTS } from '../src/music/playlists';
import { normaliseSource } from '../src/music/resolve';
import { safeImageUrl } from '../src/themes/backgrounds';
import { EFFECT_KEYS, FONT_KEYS, ICON_KEYS, LINE_LIMITS, MAX_ADDED_MODES, TEXT_LIMITS } from '../src/themes/limits';

export { EFFECT_KEYS, FONT_KEYS, ICON_KEYS };

/*
 * A visitor's saved data (`profiles.data`, the backup shape minus pictures),
 * edited the way the Customize panel edits it — for the AI tools in
 * server/mcp.ts. Pure functions: they take the record, change it in place,
 * and throw `ToolError` with a sentence a person can act on.
 *
 * The browser still runs everything it loads through `sanitizeCustomization`,
 * so a mistake here can never reach the page; these checks are about telling
 * the AI what went wrong instead of having the change silently dropped.
 */

export class ToolError extends Error {}

/** Built-in mode ids, from the playlist catalogue (which has no UI imports). */
export const BUILT_IN_MODES: readonly string[] = Object.keys(PLAYLISTS);

export const COLOR_KEYS = [
  'primary', 'accent', 'background', 'text', 'secondary',
  'backgroundAlt', 'surface', 'muted', 'border', 'glow',
] as const;
export const PREFERENCE_KEYS = ['motion', 'ambient', 'clock', 'hud', 'quotes'] as const;

const HEX = /^#[0-9a-f]{6}$/i;
const ADDED_ID = /^my-[a-z0-9]{4,16}$/;

type Edit = Record<string, unknown> & {
  hidden?: boolean;
  deleted?: boolean;
  removedPlaylists?: string[];
  playlistNames?: Record<string, string>;
  playlistSources?: Record<string, string>;
  colors?: Record<string, string>;
};
interface CustomPlaylist {
  id: string;
  name: string;
  source: string;
}
export interface VibeData {
  customization: { edits: Record<string, Edit>; added: { id: string; baseId: string }[]; order: string[] };
  preferences: Record<string, boolean>;
  customPlaylists: Record<string, CustomPlaylist[]>;
  playlistOverrides: Record<string, string>;
  [field: string]: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A stored map copied onto a null-prototype object. Profiles are stored as given, so a key
 * like "__proto__" can arrive from the cloud copy or a tool call; on a plain `{}`,
 * `edits[id] ??= {}` would then hand back Object.prototype and every later write would
 * land on the prototype the whole Functions isolate shares (and the MCP SDK's strict
 * JSON-RPC parse rejects every message once it has inherited keys).
 */
const ownMap = <T>(value: unknown): Record<string, T> =>
  Object.assign(Object.create(null) as Record<string, T>, isRecord(value) ? value : {});

/** Any stored record (or none) as a complete `VibeData`. */
export function asVibeData(raw: unknown): VibeData {
  const data = isRecord(raw) ? raw : {};
  const custom = isRecord(data.customization) ? data.customization : {};
  const added = Array.isArray(custom.added) ? (custom.added as unknown[]) : [];
  return {
    ...data,
    app: 'vibe-mode',
    version: 1,
    customization: {
      edits: ownMap(custom.edits),
      // Only real listener-added ids: the browser drops anything else on load too (sanitizeCustomization).
      added: added.filter(
        (mode): mode is VibeData['customization']['added'][number] =>
          isRecord(mode) && typeof mode.id === 'string' && ADDED_ID.test(mode.id),
      ),
      order: Array.isArray(custom.order) ? (custom.order as string[]) : [],
    },
    preferences: isRecord(data.preferences) ? (data.preferences as VibeData['preferences']) : {},
    customPlaylists: ownMap(data.customPlaylists),
    playlistOverrides: ownMap(data.playlistOverrides),
  };
}

const randomId = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => '0123456789abcdefghijklmnopqrstuvwxyz'[byte % 36]).join('');

const allModes = (data: VibeData) => [...BUILT_IN_MODES, ...data.customization.added.map((mode) => mode.id)];
const baseOf = (data: VibeData, id: string) =>
  BUILT_IN_MODES.includes(id) ? id : data.customization.added.find((mode) => mode.id === id)?.baseId;

function requireMode(data: VibeData, id: string): string {
  if (!allModes(data).includes(id)) {
    throw new ToolError(`There is no mode "${id}". Modes: ${allModes(data).join(', ')}.`);
  }
  return id;
}

const editOf = (data: VibeData, id: string): Edit => (data.customization.edits[id] ??= {});

const visibleCount = (data: VibeData) =>
  allModes(data).filter((id) => !data.customization.edits[id]?.hidden && !data.customization.edits[id]?.deleted).length;

function text(value: string, field: keyof typeof TEXT_LIMITS): string {
  if (value.length > TEXT_LIMITS[field]) {
    throw new ToolError(`${field} can be at most ${TEXT_LIMITS[field]} characters.`);
  }
  return value;
}

/** A list of lines within the same limits the Customize panel keeps (limits.ts). */
function lineList(value: string[], field: keyof typeof LINE_LIMITS, label: string): string[] {
  const [count, length] = LINE_LIMITS[field];
  if (value.length > count || value.some((line) => line.length > length)) {
    throw new ToolError(`At most ${count} ${label} of ${length} characters each.`);
  }
  return value;
}

/** The fields an assistant can see and change on a mode — what the Customize panel edits. */
const EDIT_FIELDS = ['name', 'shortName', 'kicker', 'description', 'quotes', 'ticker', 'stats', 'hud', 'colors', 'effects', 'icon', 'headingFont'] as const;

/* ── Reading ───────────────────────────────────────────────────────────── */

/** Everything an assistant needs to talk about the visitor's modes. */
export function overview(data: VibeData) {
  const { edits, added, order } = data.customization;
  return {
    modes: allModes(data).map((id) => {
      const edit = edits[id] ?? {};
      const base = baseOf(data, id) as string;
      const removed = new Set(edit.removedPlaylists ?? []);
      // What the person changed (the rest is the built-in mode's look), named as update_mode names it.
      const changed = Object.fromEntries(
        EDIT_FIELDS.filter((key) => edit[key] !== undefined).map((key) => [
          { kicker: 'statusLine', hud: 'statusBar' }[key as string] ?? key,
          edit[key],
        ]),
      );
      return {
        id,
        ...(id === base ? { builtIn: true } : { copyOf: base }),
        ...(typeof edit.name === 'string' ? { name: edit.name } : {}),
        ...(Object.keys(changed).length ? { changed } : {}),
        hidden: edit.hidden === true,
        deleted: edit.deleted === true,
        picture:
          edit.image === undefined ? 'default' : edit.image === null ? 'none' : edit.image === 'upload' ? 'uploaded' : edit.image,
        playlists: [
          ...(PLAYLISTS[base] ?? [])
            .filter((playlist) => !removed.has(playlist.id))
            .map((playlist) => ({
              id: playlist.id,
              name: edit.playlistNames?.[playlist.id] ?? playlist.name,
              link: edit.playlistSources?.[playlist.id] ? 'yours' : 'default',
            })),
          ...(data.customPlaylists[id] ?? []).map((playlist) => ({ id: playlist.id, name: playlist.name, link: 'yours' })),
        ],
        // Built-in playlists taken out of this mode: update_playlist with restore brings one back.
        ...(removed.size ? { removedPlaylists: [...removed] } : {}),
      };
    }),
    order: order.length ? order : undefined,
    addedModes: added.length,
    preferences: data.preferences,
  };
}

/* ── Modes ─────────────────────────────────────────────────────────────── */

export interface ModePatch {
  name?: string;
  shortName?: string;
  statusLine?: string;
  description?: string;
  quotes?: string[];
  /** Lines of the scrolling ticker in the status strip. */
  ticker?: string[];
  /** "Label: value" lines for the stats panel. */
  stats?: string[];
  /** "Label: value" lines for the status bar. */
  statusBar?: string[];
  colors?: Partial<Record<(typeof COLOR_KEYS)[number], string>>;
  /** Atmosphere layers on (true) or off (false); the ones not named keep their setting. */
  effects?: Partial<Record<(typeof EFFECT_KEYS)[number], boolean>>;
  icon?: (typeof ICON_KEYS)[number];
  headingFont?: (typeof FONT_KEYS)[number];
  hidden?: boolean;
  /** An http(s) URL or site path, "none" for the colour gradient, "default" for the site's picture. */
  picture?: string;
}

/** Returns true when the mode's uploaded picture should be deleted too. */
export function updateMode(data: VibeData, id: string, patch: ModePatch): { dropUpload: boolean } {
  requireMode(data, id);
  const edit = editOf(data, id);
  if (patch.name !== undefined) edit.name = text(patch.name.trim(), 'name');
  if (patch.shortName !== undefined) edit.shortName = text(patch.shortName.trim(), 'shortName');
  if (patch.statusLine !== undefined) edit.kicker = text(patch.statusLine, 'kicker');
  if (patch.description !== undefined) edit.description = text(patch.description, 'description');
  if (patch.quotes !== undefined) edit.quotes = lineList(patch.quotes, 'quotes', 'quotes');
  if (patch.ticker !== undefined) edit.ticker = lineList(patch.ticker, 'ticker', 'ticker lines');
  if (patch.stats !== undefined) edit.stats = lineList(patch.stats, 'stats', 'stats lines');
  if (patch.statusBar !== undefined) edit.hud = lineList(patch.statusBar, 'hud', 'status-bar lines');
  if (patch.effects) {
    for (const [key, on] of Object.entries(patch.effects)) {
      if (!(EFFECT_KEYS as readonly string[]).includes(key) || typeof on !== 'boolean') {
        throw new ToolError(`Atmosphere layers are true/false for: ${EFFECT_KEYS.join(', ')}.`);
      }
    }
    edit.effects = { ...(edit.effects as Record<string, boolean> | undefined), ...patch.effects };
  }
  if (patch.icon !== undefined) {
    if (!(ICON_KEYS as readonly string[]).includes(patch.icon)) throw new ToolError(`Icons: ${ICON_KEYS.join(', ')}.`);
    edit.icon = patch.icon;
  }
  if (patch.headingFont !== undefined) {
    if (!(FONT_KEYS as readonly string[]).includes(patch.headingFont)) throw new ToolError(`Heading fonts: ${FONT_KEYS.join(', ')}.`);
    edit.headingFont = patch.headingFont;
  }
  if (patch.colors) {
    for (const [key, value] of Object.entries(patch.colors)) {
      if (!(COLOR_KEYS as readonly string[]).includes(key) || typeof value !== 'string' || !HEX.test(value)) {
        throw new ToolError(`Colours are "#rrggbb" values for: ${COLOR_KEYS.join(', ')}.`);
      }
    }
    edit.colors = { ...edit.colors, ...Object.fromEntries(Object.entries(patch.colors).map(([k, v]) => [k, (v as string).toLowerCase()])) };
  }
  if (patch.hidden !== undefined) {
    if (patch.hidden && !edit.hidden && !edit.deleted && visibleCount(data) <= 1) {
      throw new ToolError('That is the last visible mode; show another one first.');
    }
    edit.hidden = patch.hidden || undefined;
  }
  let dropUpload = false;
  if (patch.picture !== undefined) {
    if (patch.picture === 'default') delete edit.image;
    else if (patch.picture === 'none') edit.image = null;
    else {
      const url = safeImageUrl(patch.picture.trim());
      if (!url) throw new ToolError('A picture must be an https:// link or a /path on this site.');
      edit.image = url;
    }
    dropUpload = true;
  }
  return { dropUpload };
}

/**
 * A new mode; returns its id. A copy takes the source's look and the person's
 * own playlists; `blank` (like "New mode" in the panel) borrows only its
 * colours and fonts and starts empty — no picture, words or playlists.
 */
export function addMode(data: VibeData, copyOf: string, name?: string, blank = false): string {
  requireMode(data, copyOf);
  // The same cap as the Customize panel: the browser keeps only the first
  // MAX_ADDED_MODES when it reads the data back, so a mode past it would be
  // reported as added, never appear, and vanish on the browser's next save.
  if (data.customization.added.length >= MAX_ADDED_MODES) {
    throw new ToolError(`There are already ${MAX_ADDED_MODES} own modes — remove one first.`);
  }
  const id = `my-${randomId(8)}`;
  const source = data.customization.edits[copyOf] ?? {};
  // Like "Make a copy" in the panel, minus an uploaded picture: that lives in
  // its own table, so the copy starts on the default picture instead.
  const base = baseOf(data, copyOf) as string;
  const edit: Edit = blank
    ? {
        shortName: 'New',
        kicker: '',
        description: 'A place of my own.',
        icon: 'sparkle',
        image: null,
        quotes: [],
        stats: [],
        hud: [],
        ticker: [],
        effects: {},
        removedPlaylists: (PLAYLISTS[base] ?? []).map((playlist) => playlist.id),
      }
    : { ...structuredClone(source), hidden: undefined, deleted: undefined };
  if (edit.image === 'upload') delete edit.image;
  const fallback = blank ? 'New mode' : `My ${typeof source.name === 'string' ? source.name : copyOf}`;
  edit.name = text((name ?? fallback).trim() || fallback, 'name');
  data.customization.added.push({ id, baseId: base });
  data.customization.edits[id] = edit;
  if (data.customization.order.length) data.customization.order.push(id);
  const own = blank ? undefined : data.customPlaylists[copyOf];
  if (own?.length) data.customPlaylists[id] = own.map((playlist) => ({ ...playlist, id: `custom-${randomId(8)}` }));
  return id;
}

/**
 * Undoes every change to a mode, as "Reset" in the panel does: it looks as it
 * shipped again, picture included. A person's own mode keeps its name, so two
 * modes don't end up with the same one. The caller deletes its uploaded picture too.
 */
export function resetMode(data: VibeData, id: string): void {
  requireMode(data, id);
  const name = ADDED_ID.test(id) ? data.customization.edits[id]?.name : undefined;
  delete data.customization.edits[id];
  if (typeof name === 'string') data.customization.edits[id] = { name };
}

/** Puts a mode at `position` (1 = first) in the picker and number keys. */
export function moveMode(data: VibeData, id: string, position: number): void {
  requireMode(data, id);
  const all = allModes(data);
  // The stored order first (known ids only), then any mode it doesn't list, in
  // catalogue order — how buildThemes reads it in the browser.
  const order = [...new Set([...data.customization.order.filter((item) => all.includes(item)), ...all])].filter(
    (item) => item !== id,
  );
  order.splice(Math.min(Math.max(Math.round(position), 1), order.length + 1) - 1, 0, id);
  data.customization.order = order;
}

/** Built-in modes go to the bin (restorable); added ones are removed. */
export function removeMode(data: VibeData, id: string): 'binned' | 'removed' {
  requireMode(data, id);
  const edit = data.customization.edits[id] ?? {};
  if (!edit.hidden && !edit.deleted && visibleCount(data) <= 1) {
    throw new ToolError('That is the last visible mode; it can’t be removed.');
  }
  if (ADDED_ID.test(id)) {
    delete data.customization.edits[id];
    data.customization.added = data.customization.added.filter((mode) => mode.id !== id);
    data.customization.order = data.customization.order.filter((item) => item !== id);
    delete data.customPlaylists[id];
    return 'removed';
  }
  editOf(data, id).deleted = true;
  return 'binned';
}

export function restoreMode(data: VibeData, id: string): void {
  requireMode(data, id);
  const edit = editOf(data, id);
  delete edit.deleted;
  delete edit.hidden;
}

/* ── Playlists ─────────────────────────────────────────────────────────── */

function source(link: string): string {
  const normalised = normaliseSource(link);
  if (!normalised) {
    throw new ToolError('That isn’t a YouTube playlist or video link (or id). Use a link with "list=" or "v=".');
  }
  return normalised;
}

export function addPlaylist(data: VibeData, modeId: string, name: string, link: string): string {
  requireMode(data, modeId);
  const id = `custom-${randomId(8)}`;
  (data.customPlaylists[modeId] ??= []).push({ id, name: name.trim().slice(0, 60) || 'My playlist', source: source(link) });
  return id;
}

export interface PlaylistPatch {
  name?: string;
  /** A new link; an empty string sends a built-in playlist back to the site's default. */
  link?: string;
  remove?: boolean;
  /** Puts a removed built-in playlist back in the mode. */
  restore?: boolean;
}

export function updatePlaylist(data: VibeData, modeId: string, playlistId: string, patch: PlaylistPatch): void {
  requireMode(data, modeId);
  const own = data.customPlaylists[modeId]?.find((playlist) => playlist.id === playlistId);
  if (own) {
    if (patch.remove) {
      data.customPlaylists[modeId] = data.customPlaylists[modeId].filter((playlist) => playlist !== own);
      return;
    }
    if (patch.name !== undefined) own.name = patch.name.trim().slice(0, 60) || own.name;
    if (patch.link !== undefined) own.source = source(patch.link);
    return;
  }
  const builtIn = (PLAYLISTS[baseOf(data, modeId) as string] ?? []).some((playlist) => playlist.id === playlistId);
  if (!builtIn) throw new ToolError(`Mode "${modeId}" has no playlist "${playlistId}".`);
  const edit = editOf(data, modeId);
  if (patch.remove) {
    edit.removedPlaylists = [...new Set([...(edit.removedPlaylists ?? []), playlistId])];
    return;
  }
  if (patch.restore) {
    const left = (edit.removedPlaylists ?? []).filter((id) => id !== playlistId);
    if (left.length) edit.removedPlaylists = left;
    else delete edit.removedPlaylists;
  }
  if (patch.name !== undefined) edit.playlistNames = { ...edit.playlistNames, [playlistId]: patch.name.trim().slice(0, 60) };
  if (patch.link !== undefined) {
    const sources = { ...edit.playlistSources };
    if (patch.link.trim()) sources[playlistId] = source(patch.link);
    else delete sources[playlistId];
    edit.playlistSources = sources;
    // The old Settings field outranks everything; a relink is the newer intent.
    delete data.playlistOverrides[playlistId];
  }
}

export function setPreferences(data: VibeData, preferences: Partial<Record<(typeof PREFERENCE_KEYS)[number], boolean>>): void {
  data.preferences = { ...data.preferences, ...preferences };
}
