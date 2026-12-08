import { useEffect, useState } from 'react';
import { useVibe } from '@/state/vibe-context';
import { useToast } from '@/state/toast-context';
import { findIn } from '@/themes/customize';
import { readSharedModeLink } from '@/utils/sharedModeLink';
import { track } from '@/utils/analytics';

/**
 * Opening a friend's `#add=…` link (utils/sharedModeLink.ts) adds their mode
 * here and takes you into it. Adding never overwrites: it is the same path as
 * "Restore from file" with a shared mode.
 */
export function useSharedModeLink() {
  const { importSettings, allThemes, enter } = useVibe();
  const { push } = useToast();
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    const { hash } = window.location;
    if (!hash.startsWith('#add=')) return;
    // Cleared before anything async, so StrictMode's second run (and a reload)
    // finds nothing and can't add the same mode twice.
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
    void readSharedModeLink(hash).then((raw) => {
      const result = raw ? importSettings(raw) : null;
      if (result?.kind !== 'mode') {
        push('Couldn’t add that mode — the link may be cut short, or you already have 50 of your own.', 'LINK');
        return;
      }
      track('restore', 'shared link');
      setAdded(result.id);
    });
    // Once, on load: this is about the link the page was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // `enter` looks the id up in the list, which only has the new mode after the
  // import has rendered — so wait for it to appear.
  useEffect(() => {
    if (!added) return;
    const mode = findIn(allThemes, added);
    if (!mode) return;
    setAdded(null);
    enter(mode.id);
    push(`Added “${mode.name}” from a shared link — it’s yours now.`, 'SHARED');
  }, [added, allThemes, enter, push]);
}
