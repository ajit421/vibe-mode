import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from './index';

// public/site.webmanifest is static JSON, so its long-press shortcuts can't be
// derived from THEMES: this keeps them from pointing at a mode that's gone.
describe('site.webmanifest shortcuts', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../public/site.webmanifest', import.meta.url), 'utf8')) as {
    shortcuts: { name: string; url: string }[];
  };

  it('open built-in modes, by their current names', () => {
    expect(manifest.shortcuts.length).toBeGreaterThan(0);
    for (const shortcut of manifest.shortcuts) {
      const id = new URL(shortcut.url, 'https://x.test').searchParams.get('mode');
      const theme = THEMES.find((t) => t.id === id);
      expect(theme, shortcut.url).toBeDefined();
      expect(shortcut.name).toBe(theme!.name);
    }
  });
});
