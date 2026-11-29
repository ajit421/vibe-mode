import { describe, expect, it } from 'vitest';
import { sanitizeCustomization } from '../src/themes/customize';
import { MAX_ADDED_MODES } from '../src/themes/limits';
import {
  BUILT_IN_MODES,
  ToolError,
  addMode,
  addPlaylist,
  asVibeData,
  moveMode,
  overview,
  removeMode,
  resetMode,
  restoreMode,
  updateMode,
  updatePlaylist,
} from './vibe';

const PL = 'PL1234567890abcdef';
const fresh = () => asVibeData(undefined);

describe('what an assistant can change, checked like the Customize panel', () => {
  it('knows the built-in modes and their playlists', () => {
    expect(BUILT_IN_MODES).toContain('metro');
    const metro = overview(fresh()).modes.find((mode) => mode.id === 'metro')!;
    expect(metro).toMatchObject({ builtIn: true, hidden: false, picture: 'default' });
    expect(metro.playlists.map((p) => p.id)).toContain('metro-vibes');
  });

  it('edits a mode, and the browser’s own sanitiser keeps every field', () => {
    const data = fresh();
    updateMode(data, 'metro', {
      name: 'Late Metro',
      statusLine: 'LAST TRAIN',
      quotes: ['One', 'Two'],
      colors: { primary: '#FF0000' },
      picture: 'https://example.com/a.avif',
    });
    const kept = sanitizeCustomization(data.customization, new Set(BUILT_IN_MODES)).edits.metro;
    expect(kept).toMatchObject({
      name: 'Late Metro',
      kicker: 'LAST TRAIN',
      quotes: ['One', 'Two'],
      colors: { primary: '#ff0000' },
      image: 'https://example.com/a.avif',
    });
  });

  it('edits everything the Customize panel can, and the sanitiser keeps it all', () => {
    const data = fresh();
    updateMode(data, 'metro', {
      ticker: ['> Next stop: chai'],
      stats: ['SPEED: 80 km/h'],
      statusBar: ['LINE: Blue'],
      effects: { grain: false, haze: true },
      icon: 'coffee',
      headingFont: 'serif',
    });
    updateMode(data, 'metro', { effects: { dust: true } }); // the others keep their setting
    const kept = sanitizeCustomization(data.customization, new Set(BUILT_IN_MODES)).edits.metro;
    expect(kept).toMatchObject({
      ticker: ['> Next stop: chai'],
      stats: ['SPEED: 80 km/h'],
      hud: ['LINE: Blue'],
      effects: { grain: false, haze: true, dust: true },
      icon: 'coffee',
      headingFont: 'serif',
    });
    expect(overview(data).modes.find((mode) => mode.id === 'metro')!.changed).toMatchObject({ icon: 'coffee', statusBar: ['LINE: Blue'] });
    expect(() => updateMode(data, 'metro', { icon: 'rocket' as never })).toThrow(/Icons/);
    expect(() => updateMode(data, 'metro', { headingFont: 'comic' as never })).toThrow(/fonts/);
    expect(() => updateMode(data, 'metro', { effects: { lasers: true } as never })).toThrow(/Atmosphere/);
    expect(() => updateMode(data, 'metro', { statusBar: Array(9).fill('A: b') })).toThrow(/At most 8/);
  });

  it('makes a blank mode, resets a mode, and reorders the picker', () => {
    const data = fresh();
    addPlaylist(data, 'metro', 'Mine', PL);
    const blank = addMode(data, 'metro', undefined, true);
    const kept = sanitizeCustomization(data.customization, new Set(BUILT_IN_MODES)).edits[blank];
    expect(kept).toMatchObject({ name: 'New mode', image: null, quotes: [], removedPlaylists: ['metro-vibes', 'metro-rush'] });
    expect(data.customPlaylists[blank]).toBeUndefined(); // starts with no playlists

    updateMode(data, 'metro', { name: 'Changed', icon: 'night' });
    resetMode(data, 'metro');
    expect(data.customization.edits.metro).toBeUndefined();
    updateMode(data, blank, { name: 'Hostel', icon: 'night' });
    resetMode(data, blank);
    expect(data.customization.edits[blank]).toEqual({ name: 'Hostel' }); // an own mode keeps its name

    moveMode(data, blank, 1);
    expect(data.customization.order[0]).toBe(blank);
    expect(data.customization.order).toHaveLength(BUILT_IN_MODES.length + 1);
    moveMode(data, 'metro', 99); // past the end = last
    expect(data.customization.order.at(-1)).toBe('metro');
  });

  it('refuses what the site would refuse, with a reason', () => {
    const data = fresh();
    expect(() => updateMode(data, 'nowhere', {})).toThrow(/no mode "nowhere"/);
    expect(() => updateMode(data, 'metro', { name: 'x'.repeat(41) })).toThrow(ToolError);
    expect(() => updateMode(data, 'metro', { colors: { primary: 'red' } })).toThrow(/#rrggbb/);
    expect(() => updateMode(data, 'metro', { picture: 'javascript:alert(1)' })).toThrow(/https/);
    expect(() => addPlaylist(data, 'metro', 'x', 'not a link')).toThrow(/YouTube/);
  });

  it('copies a mode under a new id the browser accepts, with its own playlists', () => {
    const data = fresh();
    addPlaylist(data, 'metro', 'Mine', PL);
    const id = addMode(data, 'metro', 'Copy');
    const kept = sanitizeCustomization(data.customization, new Set(BUILT_IN_MODES));
    expect(kept.added).toEqual([{ id, baseId: 'metro' }]);
    expect(kept.edits[id].name).toBe('Copy');
    expect(data.customPlaylists[id][0].name).toBe('Mine');
    expect(data.customPlaylists[id][0].id).not.toBe(data.customPlaylists.metro[0].id);
    // A copy of a copy still points at the built-in mode.
    const second = addMode(data, id);
    expect(data.customization.added.at(-1)).toEqual({ id: second, baseId: 'metro' });
  });

  it('stops at the same cap on own modes as the Customize panel', () => {
    const data = fresh();
    while (data.customization.added.length < MAX_ADDED_MODES) addMode(data, 'metro');
    expect(() => addMode(data, 'metro')).toThrow(/remove one first/);
    expect(data.customization.added).toHaveLength(MAX_ADDED_MODES);
  });

  it('bins built-in modes, deletes added ones, and never empties the picker', () => {
    const data = fresh();
    expect(removeMode(data, 'metro')).toBe('binned');
    restoreMode(data, 'metro');
    expect(data.customization.edits.metro.deleted).toBeUndefined();
    const id = addMode(data, 'metro');
    expect(removeMode(data, id)).toBe('removed');
    expect(data.customization.added).toEqual([]);

    for (const mode of BUILT_IN_MODES.slice(1)) updateMode(data, mode, { hidden: true });
    expect(() => updateMode(data, BUILT_IN_MODES[0], { hidden: true })).toThrow(/last visible/);
    expect(() => removeMode(data, BUILT_IN_MODES[0])).toThrow(/last visible/);
  });

  it('relinks, renames and removes built-in and own playlists', () => {
    const data = fresh();
    updatePlaylist(data, 'metro', 'metro-vibes', { name: 'Tunnel', link: `https://www.youtube.com/playlist?list=${PL}` });
    expect(data.customization.edits.metro).toMatchObject({
      playlistNames: { 'metro-vibes': 'Tunnel' },
      playlistSources: { 'metro-vibes': PL },
    });
    updatePlaylist(data, 'metro', 'metro-vibes', { link: '' });
    expect(data.customization.edits.metro.playlistSources).toEqual({});
    updatePlaylist(data, 'metro', 'metro-rush', { remove: true });
    expect(data.customization.edits.metro.removedPlaylists).toEqual(['metro-rush']);
    expect(overview(data).modes.find((mode) => mode.id === 'metro')!.removedPlaylists).toEqual(['metro-rush']);
    updatePlaylist(data, 'metro', 'metro-rush', { restore: true });
    expect(data.customization.edits.metro.removedPlaylists).toBeUndefined();
    expect(overview(data).modes.find((mode) => mode.id === 'metro')!.playlists.map((list) => list.id)).toContain('metro-rush');

    const own = addPlaylist(data, 'metro', 'Mine', PL);
    updatePlaylist(data, 'metro', own, { remove: true });
    expect(data.customPlaylists.metro).toEqual([]);
    expect(() => updatePlaylist(data, 'metro', 'nope', {})).toThrow(/no playlist/);
  });
});

describe("stored keys never reach Object.prototype (audit run-1)", () => {
  const polluted = () => ["name", "hidden", "deleted", "quotes"].filter((key) => Object.prototype.hasOwnProperty.call(Object.prototype, key));

  it("drops added modes whose id is not a listener-added id", () => {
    const data = asVibeData(JSON.parse('{"customization":{"added":[{"id":"__proto__","baseId":"metro"},{"id":"my-abcd1234","baseId":"metro"}],"edits":{},"order":[]}}'));
    expect(data.customization.added.map((mode) => mode.id)).toEqual(["my-abcd1234"]);
    expect(() => updateMode(data, "__proto__", { name: "X", hidden: false })).toThrow(ToolError);
    expect(polluted()).toEqual([]);
  });

  it("keeps an own \"__proto__\" key in stored maps as plain data", () => {
    const data = asVibeData(JSON.parse('{"customization":{"edits":{"__proto__":{"name":"x"}},"added":[],"order":[]},"customPlaylists":{"__proto__":[]}}'));
    updateMode(data, "metro", { name: "Metro 2", hidden: false });
    removeMode(data, "metro");
    expect(polluted()).toEqual([]);
    expect(JSON.parse(JSON.stringify(data)).customization.edits.metro.name).toBe("Metro 2");
  });
});
