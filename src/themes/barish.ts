import { CloudRain } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const barish: VibeTheme = {
  id: 'barish',
  name: 'Barish',
  shortName: 'Barish',
  description: 'Rain on the window, pakode in the kitchen, nowhere you have to be.',
  icon: CloudRain,
  aliases: ['baarish', 'rain', 'monsoon'],

  colors: {
    primary: '#5eead4',
    secondary: '#93c5fd',
    accent: '#bef264',
    background: '#070c0d',
    backgroundAlt: '#10191b',
    surface: '#0d1517',
    text: '#e6f1f0',
    muted: '#8fa6a6',
    border: '#1b2a2c',
    glow: '#5eead4',
  },

  typography: {
    heading: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
    body: 'Inter, "Segoe UI", system-ui, sans-serif',
    mono: '"IBM Plex Mono", "Cascadia Mono", Consolas, monospace',
    headingTracking: '-0.02em',
  },

  background: {
    type: 'gradient',
    gradient:
      'radial-gradient(100% 75% at 70% 5%, rgba(94,234,212,0.14) 0%, transparent 58%),' +
      'radial-gradient(90% 70% at 10% 95%, rgba(147,197,253,0.10) 0%, transparent 60%),' +
      'linear-gradient(178deg, #121c1e 0%, #0a1113 58%, #070c0d 100%)',
    overlay: 'radial-gradient(130% 100% at 50% 0%, transparent 45%, rgba(0,0,0,0.5) 100%)',
  },

  hero: {
    kicker: 'MONSOON · 100% HUMIDITY · 0% PLANS',
  },

  playlists: playlistsFor('barish'),

  quotes: [
    'Pakode banaye?',
    'Aaj toh chhutti honi chahiye.',
    'Chhata ghar pe bhool gaya.',
    'Mitti ki khushboo.',
    'Barish mein chai alag hi lagti hai.',
    'Light gayi, mood aaya.',
    'Gaadi nahi chalegi, paani bhar gaya.',
    'Kapde sukhenge kab?',
    'Bas khidki ke paas baithna hai.',
    'Purane gaane, nayi barish.',
  ],

  stats: [
    { label: 'RAINFALL', value: 'Heavy' },
    { label: 'PAKODE', value: 'Second batch' },
    { label: 'CHHATA', value: 'Missing' },
    { label: 'HUMIDITY', value: 'Yes', meter: 1 },
    { label: 'COSY', value: 'Maximum', meter: 0.92 },
  ],

  hud: [
    { label: 'WEATHER', value: 'Barish hi barish' },
    { label: 'ROADS', value: 'Pool mode' },
    { label: 'POWER', value: 'Flickering' },
  ],

  ticker: [
    '> Alert: rain intensifies. Chai production up 200%.',
    '> Local train delayed. Everyone at home, unbothered.',
    '> Window: open a crack, just to hear it.',
    '> Kitchen: besan detected.',
    '> Clothes on the line: lost cause.',
  ],

  effects: { haze: true, grain: true, vignette: true },

  seo: {
    title: 'Barish — Rain Outside, Old Songs Inside.',
    description:
      'Monsoon at the window, chai and pakode, and the songs that only sound right when it is raining.',
  },
};
