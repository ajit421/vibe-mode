import { useEffect, useRef } from 'react';
import { usePlayer } from '@/state/player-context';
import { useVibe } from '@/state/vibe-context';
import { useSync } from '@/state/sync-context';
import { pollRemote, type RemoteCommand } from '@/sync/api';
import { readRecord } from '@/sync/sync';
import { knownTitle, trackTitle } from '@/music/titles';

/** How often a listening tab checks for commands. Each check is one request against the free 100k/day. */
const POLL_MS = 4_000;

/**
 * Lets an AI assistant drive the player in this tab, through the MCP server
 * (server/mcp.ts → `control_player`). Only while a signed-in listener switched
 * it on in the Account panel — until then it does nothing and costs nothing.
 * A refused poll (the key was signed out elsewhere) switches it off for good,
 * rather than spending a request every few seconds on a key that is gone.
 *
 * Each poll reports what's playing (only when that changed), runs the queued
 * commands in order, and reloads the cloud copy when an assistant changed
 * the modes. Commands run as if the listener pressed the buttons; "play"
 * works once they've interacted with the page, as browsers require.
 */
export function RemoteControl() {
  const { remoteControl, setRemoteControl, refresh } = useSync();
  const player = usePlayer();
  const { theme, playlist, playlists, allThemes, selectTheme, selectPlaylist } = useVibe();

  const latest = useRef({ player, theme, playlist, playlists, allThemes, selectTheme, selectPlaylist, refresh, setRemoteControl });
  latest.current = { player, theme, playlist, playlists, allThemes, selectTheme, selectPlaylist, refresh, setRemoteControl };

  useEffect(() => {
    if (!remoteControl) return;
    let stopped = false;
    let timer: number | undefined;
    let reported = '';
    /**
     * Commands naming a mode or playlist this tab doesn't have yet. An
     * assistant that adds a playlist and picks it at once is ahead of the tab:
     * the new one arrives with the cloud copy a poll or two later. Retried for
     * a few polls instead of dropped.
     */
    let waiting: { command: RemoteCommand; tries: number }[] = [];

    /** Runs one command; false when it names a mode or playlist that isn't here (yet). */
    const run = ({ action, value }: RemoteCommand): boolean => {
      const { player: p, playlists: list, allThemes: modes, playlist: current } = latest.current;
      if (action === 'play') p.play();
      else if (action === 'pause') p.pause();
      else if (action === 'next') p.next();
      else if (action === 'previous') p.previous();
      else if (action === 'mute' && !p.isMuted) p.toggleMute();
      else if (action === 'unmute' && p.isMuted) p.toggleMute();
      else if (action === 'set_volume') p.setVolume(Number(value));
      else if (action === 'shuffle_on' || action === 'shuffle_off') {
        if (p.shuffle !== (action === 'shuffle_on')) p.toggleShuffle();
      } else if (action === 'repeat_on' || action === 'repeat_off') {
        if (p.repeat !== (action === 'repeat_on')) p.toggleRepeat();
      } else if (action === 'sleep') p.setSleepTimer(Number(value) || null);
      else if (action === 'play_track') {
        const index = Number(value) - 1;
        if (index >= 0 && index < p.trackCount) p.playTrackAt(index);
      } else if (action === 'stop_demo') p.stopDemo();
      else if (action === 'seek') {
        // "+30" / "-15" move from where the song is; "90" jumps to 1:30.
        const amount = Number(value);
        if (Number.isFinite(amount)) p.seek(Math.max(0, /^[+-]/.test(value ?? '') ? p.progress + amount : amount));
      } else if (action === 'retry') p.retry();
      else if (action === 'play_now') {
        // Demo mode: plays it without saving anything (server/mcp.ts play_now checked the link).
        try {
          const { source, name } = JSON.parse(value ?? '') as { source?: unknown; name?: unknown };
          if (typeof source === 'string') p.tryNow(source, typeof name === 'string' ? name : undefined);
        } catch {
          /* not from our server: ignored */
        }
      } else if (action === 'switch_mode') {
        if (!modes.some((mode) => mode.id === value)) return false;
        latest.current.selectTheme(value!);
      } else if (action === 'select_playlist') {
        if (!list.some((item) => item.id === value)) return false;
        // Picking the playlist that is already selected doesn't change the
        // selection, so it wouldn't end a demo by itself.
        if (p.demo && current?.id === value) p.stopDemo();
        else latest.current.selectPlaylist(value!);
      }
      return true;
    };

    const tick = async () => {
      const key = readRecord().key;
      if (key) {
        const { player: p, theme: t, playlist: pl } = latest.current;
        // Titles of the playlist's opening tracks, so the assistant can play one
        // by name (play_track takes its number). Looked up once each; a report
        // only changes — and costs a write — when a new title arrives.
        const ids = p.trackIds.slice(0, 40);
        for (const id of ids) void trackTitle(id);
        const state = {
          // What this tab understands: v2 adds seek and retry (server/mcp.ts V2_ACTIONS).
          v: 2,
          mode: t.id,
          modeName: t.name,
          playlist: pl?.id ?? null,
          playlistName: pl?.name ?? null,
          playlists: latest.current.playlists.map((item) => ({ id: item.id, name: item.name })),
          // A demo plays instead of the playlist above, which is unchanged.
          demo: p.demo?.name ?? null,
          playing: p.isPlaying,
          track: p.track?.title ?? null,
          artist: p.track?.author ?? null,
          trackNumber: p.trackCount ? p.trackIndex + 1 : null,
          trackCount: p.trackCount,
          tracks: ids.map((id) => knownTitle(id)?.slice(0, 80) ?? null),
          volume: p.volume,
          muted: p.isMuted,
          shuffle: p.shuffle,
          repeat: p.repeat,
          // A fixed time, not minutes left: a countdown would change the report
          // (and cost a database write) every minute.
          sleepUntil: p.sleepEndsAt ? new Date(p.sleepEndsAt).toISOString() : null,
        };
        const snapshot = JSON.stringify(state);
        const result = await pollRemote(key, snapshot === reported ? undefined : state);
        if (!result.ok && (result.status === 401 || result.status === 403)) {
          latest.current.setRemoteControl(false);
          latest.current.refresh(); // its own load hears the 401 and signs this browser out
          return;
        }
        if (result.ok) {
          reported = snapshot;
          const todo = [...waiting, ...result.body.commands.map((command) => ({ command, tries: 0 }))];
          waiting = [];
          for (const { command, tries } of todo) {
            if (!run(command)) {
              if (tries < 5) waiting.push({ command, tries: tries + 1 });
              continue;
            }
            // A mode switch lands only after its transition (with motion on), and
            // a playlist picked straight after it is checked against — and saved
            // to — whichever mode is showing. Wait for the new one first.
            const target = command.value;
            if (command.action === 'switch_mode' && target && latest.current.allThemes.some((mode) => mode.id === target)) {
              for (let waited = 0; waited < 2_000 && latest.current.theme.id !== target; waited += 50) {
                await new Promise((resolve) => window.setTimeout(resolve, 50));
              }
            }
          }
          const version = result.body.version;
          if (version !== null && version !== readRecord().version) latest.current.refresh();
        }
      }
      if (!stopped) timer = window.setTimeout(() => void tick(), POLL_MS);
    };

    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [remoteControl]);

  return null;
}
