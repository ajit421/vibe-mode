import { describe, expect, it } from 'vitest';
import { readSharedModeLink, sharedModeLink } from './sharedModeLink';
import type { SharedMode } from '@/state/vibe-context';

const mode: SharedMode = {
  app: 'vibe-mode',
  version: 1,
  kind: 'mode',
  baseId: 'metro',
  edit: { name: 'Dilli Metro', quotes: ['Doors closing.', 'Agla station: Rajiv Chowk'] },
  playlists: [{ id: 'custom-1', name: 'Mine', source: 'PLabc' }],
  upload: `data:image/webp;base64,${'A'.repeat(5000)}`,
};

describe('a mode shared as a link', () => {
  it('round-trips through the #fragment, without the picture', async () => {
    const link = new URL(await sharedModeLink(mode, 'https://vibe.test'));
    expect(link.pathname).toBe('/');
    expect(link.hash.length).toBeLessThan(1000); // fits any chat app
    const { upload: _picture, ...rest } = mode;
    expect(await readSharedModeLink(link.hash)).toEqual(rest);
  });

  it('ignores other fragments and refuses broken ones', async () => {
    expect(await readSharedModeLink('')).toBeUndefined();
    expect(await readSharedModeLink('#top')).toBeUndefined();
    expect(await readSharedModeLink('#add=')).toBeNull();
    expect(await readSharedModeLink('#add=not-gzip')).toBeNull();
    expect(await readSharedModeLink(`#add=${'A'.repeat(40_000)}`)).toBeNull();
  });
});
