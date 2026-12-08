import { PartyPopper } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const shaadiSeason: VibeTheme = {
  id: 'shaadi-season',
  name: 'Shaadi Season',
  shortName: 'Shaadi',
  description: 'Fairy lights, a dhol in the lane and a sangeet that is not rehearsed.',
  icon: PartyPopper,
  aliases: ['shaadi', 'wedding', 'baraat', 'sangeet'],

  colors: {
    primary: '#fbbf24',
    secondary: '#f472b6',
    accent: '#fb7185',
    background: '#0f0709',
    backgroundAlt: '#22101a',
    surface: '#1a0c13',
    text: '#fbeff2',
    muted: '#b8979f',
    border: '#3a1c28',
    glow: '#fbbf24',
  },

  typography: {
    heading: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
    body: 'Inter, "Segoe UI", system-ui, sans-serif',
    mono: '"IBM Plex Mono", "Cascadia Mono", Consolas, monospace',
    headingTracking: '-0.02em',
  },

  background: {
    type: 'radial',
    gradient:
      'radial-gradient(100% 80% at 20% 10%, rgba(251,191,36,0.22) 0%, transparent 55%),' +
      'radial-gradient(90% 70% at 85% 90%, rgba(244,114,182,0.16) 0%, transparent 60%),' +
      'linear-gradient(168deg, #22101a 0%, #12080c 58%, #0c0507 100%)',
    overlay: 'radial-gradient(130% 100% at 50% 0%, transparent 42%, rgba(0,0,0,0.55) 100%)',
  },

  hero: {
    kicker: 'SANGEET TONIGHT · BARAAT AT 8 · DHOL ALREADY HERE',
  },

  playlists: playlistsFor('shaadi-season'),

  quotes: [
    'Beta, next number tumhara.',
    'Khana khul gaya!',
    'Steps yaad hain na?',
    'Ek photo, sab log idhar.',
    'Baraat late hai, as tradition demands.',
    'Chachaji ko dance floor se koi nahi hata sakta.',
    'Mehendi ka rang gehra aaya.',
    'Kapde teen baar change honge.',
    'Ye gaana phir se chalao!',
    'Shaadi kiski hai? Pata nahi, khana accha hai.',
  ],

  stats: [
    { label: 'FUNCTIONS', value: '05' },
    { label: 'OUTFIT CHANGES', value: '03' },
    { label: 'RELATIVES MET', value: '140+' },
    { label: 'DANCE', value: 'Unstoppable', meter: 0.9 },
    { label: 'SLEEP', value: 'What sleep', meter: 0.1 },
  ],

  hud: [
    { label: 'DHOL', value: 'Arrived' },
    { label: 'BARAAT', value: 'Running late' },
    { label: 'BUFFET', value: 'Open' },
  ],

  ticker: [
    '> Sangeet rehearsal: 40% choreographed. Function: tonight.',
    '> DJ: “one more time” requested 11 times.',
    '> Uncle spotted on dance floor. Not leaving.',
    '> Gulab jamun counter: queue forming.',
    '> Family group: 214 photos uploaded.',
  ],

  effects: { dust: true, grain: true, vignette: true },

  seo: {
    title: 'Shaadi Season — Dhol, Lights and One More Time.',
    description:
      'Fairy lights, a dhol in the lane and the playlist for every function from mehendi to the baraat.',
  },
};
