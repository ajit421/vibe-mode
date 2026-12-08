import { BedDouble } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const hostelRaat: VibeTheme = {
  id: 'hostel-raat',
  name: 'Hostel Raat',
  shortName: 'Hostel',
  description: 'Tubelight in the corridor, Maggi on the kettle, nobody asleep.',
  icon: BedDouble,
  aliases: ['hostel', 'hostel-night'],

  colors: {
    primary: '#a78bfa',
    secondary: '#67e8f9',
    accent: '#f472b6',
    background: '#09080f',
    backgroundAlt: '#15122a',
    surface: '#110f1f',
    text: '#ece9fb',
    muted: '#9d97b8',
    border: '#252040',
    glow: '#a78bfa',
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
      'radial-gradient(100% 80% at 80% 8%, rgba(167,139,250,0.20) 0%, transparent 58%),' +
      'radial-gradient(85% 65% at 10% 92%, rgba(103,232,249,0.10) 0%, transparent 60%),' +
      'linear-gradient(172deg, #15122a 0%, #0b0a16 58%, #08070e 100%)',
    overlay: 'radial-gradient(130% 100% at 50% 0%, transparent 42%, rgba(0,0,0,0.55) 100%)',
  },

  hero: {
    kicker: 'ROOM 214 · LIGHTS OFF AT 11 · NOBODY LISTENED',
  },

  playlists: playlistsFor('hostel-raat'),

  quotes: [
    'Warden aa raha hai!',
    'Maggi banaye?',
    'Kal se pakka padhai.',
    'Bhai charger dena.',
    'Mess ka khana phir se rajma.',
    'Ek game aur, phir sote hain.',
    'Kiska speaker hai ye?',
    'Attendance proxy laga dena.',
    'Ghar pe bolna sab theek hai.',
    '3 baje ki deep talks.',
  ],

  stats: [
    { label: 'ROOMMATES AWAKE', value: '04' },
    { label: 'MAGGI PACKETS', value: '02 left' },
    { label: 'ATTENDANCE', value: '74.9%' },
    { label: 'WI-FI', value: 'Barely', meter: 0.2 },
    { label: 'NOISE', value: 'Wing-level', meter: 0.85 },
  ],

  hud: [
    { label: 'WARDEN', value: 'Asleep (hopefully)' },
    { label: 'KETTLE', value: 'Contraband' },
    { label: 'LIGHTS', value: 'Officially off' },
  ],

  ticker: [
    '> Room 214: Maggi count dropping fast.',
    '> Corridor: footsteps detected. Lights off. LIGHTS OFF.',
    '> Wing group: “koi jaag raha hai?” — 6 replies.',
    '> Assignment due 9am. Status: not started.',
    '> Somebody’s mom calling. Everyone silent.',
  ],

  effects: { grain: true, vignette: true, haze: true },

  seo: {
    title: 'Hostel Raat — Lights Off, Speakers On.',
    description:
      'A hostel corridor after lights-out, a kettle of Maggi and the playlist the whole wing ends up singing.',
  },
};
