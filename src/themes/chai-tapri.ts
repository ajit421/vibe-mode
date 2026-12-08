import { Coffee } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const chaiTapri: VibeTheme = {
  id: 'chai-tapri',
  name: 'Chai Tapri',
  shortName: 'Tapri',
  description: 'Cutting chai, a plastic stool and three friends solving the country.',
  icon: Coffee,
  aliases: ['chai', 'tapri', 'tea'],

  colors: {
    primary: '#f0a35e',
    secondary: '#a3c585',
    accent: '#fcd34d',
    background: '#0f0a07',
    backgroundAlt: '#1f150e',
    surface: '#1a120c',
    text: '#f7ede2',
    muted: '#b09d8a',
    border: '#33251a',
    glow: '#f0a35e',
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
      'radial-gradient(110% 85% at 25% 12%, rgba(240,163,94,0.22) 0%, transparent 55%),' +
      'radial-gradient(85% 65% at 85% 90%, rgba(163,197,133,0.10) 0%, transparent 60%),' +
      'linear-gradient(170deg, #1d130c 0%, #0f0a07 58%, #0b0806 100%)',
    overlay: 'radial-gradient(130% 100% at 50% 0%, transparent 42%, rgba(0,0,0,0.55) 100%)',
  },

  hero: {
    kicker: 'BHAIYA, DO CUTTING · EK KAM SHAKKAR',
  },

  playlists: playlistsFor('chai-tapri'),

  quotes: [
    'Bhaiya, ek aur.',
    'Paise main dunga. Agli baar.',
    'Bas paanch minute, phir nikalte hain.',
    'Chai pe charcha.',
    'Kam shakkar, zyada baatein.',
    'Parle-G dip karne ka bhi ek art hai.',
    'Yahi toh asli startup meeting hai.',
    'Udhaar likh lo bhaiya.',
    'Baarish ho rahi hai, ek aur banta hai.',
    'Is tapri ne sab dekha hai.',
  ],

  stats: [
    { label: 'CUTTINGS', value: '03' },
    { label: 'BILL', value: 'Udhaar' },
    { label: 'OPINIONS', value: 'Too many' },
    { label: 'ADRAK', value: 'Strong', meter: 0.8 },
    { label: 'GOSSIP', value: 'Fresh', meter: 0.95 },
  ],

  hud: [
    { label: 'STOOL', value: 'Plastic, wobbly' },
    { label: 'KETTLE', value: 'Always on' },
    { label: 'TAB', value: '₹40 pending' },
  ],

  ticker: [
    '> Chai boiling… third time, for flavour.',
    '> Debate: cricket vs politics. Nobody winning.',
    '> Bun maska added to order.',
    '> Bhaiya remembers everyone’s order. Legend.',
    '> “Bas last chai” — said four chais ago.',
  ],

  effects: { grain: true, vignette: true, dust: true },

  seo: {
    title: 'Chai Tapri — One Cutting, Endless Baatein.',
    description:
      'A roadside chai stall, steam off the kettle and a playlist for the conversations that go on longer than planned.',
  },
};
