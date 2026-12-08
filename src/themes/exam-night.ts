import { NotebookPen } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const examNight: VibeTheme = {
  id: 'exam-night',
  name: 'Exam Night',
  shortName: 'Exam',
  description: 'Five units, one night, a desk lamp and a highlighter running dry.',
  icon: NotebookPen,
  aliases: ['exam', 'padhai', 'revision'],

  colors: {
    primary: '#fde047',
    secondary: '#f9a8d4',
    accent: '#86efac',
    background: '#080a10',
    backgroundAlt: '#121726',
    surface: '#0f131e',
    text: '#eef1f7',
    muted: '#929bb0',
    border: '#1f2638',
    glow: '#fde047',
  },

  typography: {
    heading: '"Space Grotesk", "Segoe UI", system-ui, sans-serif',
    body: 'Inter, "Segoe UI", system-ui, sans-serif',
    mono: '"IBM Plex Mono", "Cascadia Mono", Consolas, monospace',
    headingTracking: '-0.015em',
  },

  background: {
    type: 'radial',
    gradient:
      'radial-gradient(70% 60% at 30% 20%, rgba(253,224,71,0.18) 0%, transparent 60%),' +
      'radial-gradient(80% 60% at 90% 95%, rgba(249,168,212,0.08) 0%, transparent 60%),' +
      'linear-gradient(175deg, #121726 0%, #0a0d16 60%, #07090f 100%)',
    overlay: 'radial-gradient(120% 95% at 30% 15%, transparent 38%, rgba(0,0,0,0.6) 100%)',
  },

  hero: {
    kicker: 'EXAM AT 9AM · SYLLABUS: 40% · PANIC: 100%',
  },

  playlists: playlistsFor('exam-night'),

  quotes: [
    'Important questions bhej de.',
    'Ye toh syllabus mein tha hi nahi.',
    'Bas ek unit aur.',
    'Topper ke notes mil gaye!',
    'Padh liya? Haan bas revision baaki hai.',
    'Chai bana do, raat lambi hai.',
    'Pichle saal ka paper kahan hai?',
    '20 minute power nap. Alarm laga.',
    'Formula sheet likh le, kaam aayegi.',
    'Pass hona hai bas, topper nahi.',
  ],

  stats: [
    { label: 'UNITS LEFT', value: '04 of 05' },
    { label: 'HOURS LEFT', value: '07' },
    { label: 'CHAI CUPS', value: '03' },
    { label: 'FOCUS', value: 'Coming back', meter: 0.55 },
    { label: 'PANIC', value: 'Peak', meter: 0.95 },
  ],

  hud: [
    { label: 'EXAM', value: 'Tomorrow, 9AM' },
    { label: 'PHONE', value: 'Face down' },
    { label: 'NOTES', value: 'Borrowed' },
  ],

  ticker: [
    '> Unit 3 complete. Unit 4… is that even in the syllabus?',
    '> Class group: 87 unread. All asking for notes.',
    '> Highlighter status: everything is important.',
    '> Alarm set for 6:00. And 6:05. And 6:10.',
    '> Formula sheet: 2 pages, front and back.',
  ],

  effects: { grain: true, vignette: true, dust: true },

  seo: {
    title: 'Exam Night — One Lamp, Five Units, No Lyrics.',
    description:
      'A desk lamp at 2am, a pile of borrowed notes and a focus playlist that gets you to the last unit.',
  },
};
