import { ListMusic, TriangleAlert } from 'lucide-react';
import { useVibe } from '@/state/vibe-context';
import { usePlayer } from '@/state/player-context';
import { resolvePlaylistSource } from '@/music/resolve';
import { cn } from '@/utils/cn';

/**
 * Switches between the playlists a mode offers. Playlists that have no
 * YouTube ID yet are still shown — greyed, with a warning — rather than
 * hidden, so it is obvious what is left to configure.
 */
export function PlaylistChips() {
  const { theme, playlists, playlistId, selectPlaylist, playlistOverrides, isCustomPlaylist } =
    useVibe();
  // While a demo plays, no saved playlist is "on" — and picking the one that
  // was selected before has to end the demo, though the selection doesn't change.
  const { demo, stopDemo } = usePlayer();

  if (playlists.length === 0) {
    return (
      <p className="font-mono text-xs text-muted">
        No playlists in this mode yet — add one in Customize.
      </p>
    );
  }

  return (
    <div
      className="flex flex-wrap gap-2"
      role="group"
      aria-label={`Playlists for ${theme.name}`}
    >
      {playlists.map((playlist) => {
        const selected = !demo && playlist.id === playlistId;
        const configured = resolvePlaylistSource(playlist, playlistOverrides[playlist.id]) !== null;
        const own = isCustomPlaylist(playlist.id);

        return (
          <button
            key={playlist.id}
            type="button"
            onClick={() => (demo && playlist.id === playlistId ? stopDemo() : selectPlaylist(playlist.id))}
            aria-pressed={selected}
            // Without this the `title` below wins the accessible name, so the
            // chip announces its blurb instead of the playlist it switches to.
            aria-label={
              configured ? playlist.name : `${playlist.name} — not configured yet`
            }
            title={
              configured
                ? playlist.description
                : own
                  ? // A custom playlist has no defaults row behind it — the
                    // only thing that can be wrong is what was pasted in.
                    `${playlist.name} — that link didn’t resolve. Fix it in Customize.`
                  : import.meta.env.DEV
                    ? `${playlist.name} — add a 'playlist' row '${playlist.id}' to the D1 defaults table, or its link in Customize`
                    : `${playlist.name} — not set up yet. Add its link in Customize.`
            }
            className={cn(
              // `pointer-events-auto`: in the world layout these sit inside a
              // click-through column laid over the scene.
              'group pointer-events-auto inline-flex items-center gap-2 rounded-full border transition-all duration-200',
              // Press feedback, matching the scene hotspots and the mode cards.
              'active:scale-[0.96]',
              'px-3.5 py-2 text-sm',
              selected
                ? 'border-primary/60 bg-primary/14 text-ink shadow-sm shadow-glow/20'
                : 'border-line text-muted hover:border-primary/40 hover:text-ink',
            )}
          >
            {configured ? (
              <ListMusic
                className={cn('size-3.5 shrink-0', selected ? 'text-primary' : 'text-muted')}
              />
            ) : (
              <TriangleAlert className="size-3.5 shrink-0 text-primary/70" />
            )}
            <span className="font-medium">{playlist.name}</span>
            {playlist.mood && (
              <span className="vm-label rounded-full bg-ink/8 px-1.5 py-0.5 text-[0.6rem] text-muted">
                {playlist.mood}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
