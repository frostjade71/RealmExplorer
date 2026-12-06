export interface SponsorBorderTheme {
  id: string
  label: string
  preview: string
  swatchBg: string
  glow: string
  conic1: string
  conic2: string
  border: string
  barFrom: string
  barVia: string
  barTo: string
  barShadow: string
  accent: string
  borderAccent: string
}

export const SPONSOR_BORDER_THEMES: SponsorBorderTheme[] = [
  {
    id: 'diamond',
    label: 'Diamond',
    preview: 'bg-gradient-to-r from-cyan-400 to-teal-400',
    swatchBg: 'bg-gradient-to-br from-cyan-300 via-cyan-400 to-teal-500',
    glow: 'from-cyan-500 via-teal-400 to-cyan-500',
    conic1: '#22d3ee',
    conic2: '#2dd4bf',
    border: 'border-cyan-400/20',
    barFrom: 'from-cyan-400',
    barVia: 'via-teal-300',
    barTo: 'to-cyan-400',
    barShadow: 'shadow-[0_0_15px_rgba(34,211,238,0.5)]',
    accent: 'text-cyan-400',
    borderAccent: 'border-cyan-400',
  },
  {
    id: 'royal_blue',
    label: 'Royal Blue',
    preview: 'bg-gradient-to-r from-blue-500 to-indigo-500',
    swatchBg: 'bg-gradient-to-br from-blue-400 via-blue-500 to-indigo-600',
    glow: 'from-blue-600 via-indigo-500 to-blue-600',
    conic1: '#2563eb',
    conic2: '#4f46e5',
    border: 'border-blue-500/20',
    barFrom: 'from-blue-500',
    barVia: 'via-indigo-400',
    barTo: 'to-blue-500',
    barShadow: 'shadow-[0_0_15px_rgba(59,130,246,0.5)]',
    accent: 'text-blue-400',
    borderAccent: 'border-blue-500',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    preview: 'bg-gradient-to-r from-emerald-500 to-green-400',
    swatchBg: 'bg-gradient-to-br from-green-400 via-emerald-500 to-emerald-700',
    glow: 'from-emerald-600 via-green-500 to-emerald-600',
    conic1: '#059669',
    conic2: '#10b981',
    border: 'border-emerald-500/20',
    barFrom: 'from-emerald-500',
    barVia: 'via-green-400',
    barTo: 'to-emerald-500',
    barShadow: 'shadow-[0_0_15px_rgba(16,185,129,0.5)]',
    accent: 'text-emerald-400',
    borderAccent: 'border-emerald-500',
  },
  {
    id: 'dandelion',
    label: 'Dandelion',
    preview: 'bg-gradient-to-r from-yellow-400 to-amber-400',
    swatchBg: 'bg-gradient-to-br from-yellow-300 via-yellow-400 to-amber-500',
    glow: 'from-yellow-500 via-amber-400 to-yellow-500',
    conic1: '#eab308',
    conic2: '#f59e0b',
    border: 'border-yellow-400/20',
    barFrom: 'from-yellow-400',
    barVia: 'via-amber-300',
    barTo: 'to-yellow-400',
    barShadow: 'shadow-[0_0_15px_rgba(234,179,8,0.5)]',
    accent: 'text-yellow-400',
    borderAccent: 'border-yellow-400',
  },
  {
    id: 'white',
    label: 'Pure White',
    preview: 'bg-gradient-to-r from-zinc-300 to-white',
    swatchBg: 'bg-gradient-to-br from-white via-zinc-200 to-zinc-400',
    glow: 'from-zinc-300 via-white to-zinc-300',
    conic1: '#e4e4e7',
    conic2: '#ffffff',
    border: 'border-white/20',
    barFrom: 'from-zinc-300',
    barVia: 'via-white',
    barTo: 'to-zinc-300',
    barShadow: 'shadow-[0_0_15px_rgba(255,255,255,0.3)]',
    accent: 'text-zinc-300',
    borderAccent: 'border-white',
  },
  {
    id: 'redstone',
    label: 'Redstone',
    preview: 'bg-gradient-to-r from-red-500 to-rose-400',
    swatchBg: 'bg-gradient-to-br from-red-400 via-red-500 to-rose-700',
    glow: 'from-red-600 via-rose-500 to-red-600',
    conic1: '#ef4444',
    conic2: '#f43f5e',
    border: 'border-red-500/20',
    barFrom: 'from-red-500',
    barVia: 'via-rose-400',
    barTo: 'to-red-500',
    barShadow: 'shadow-[0_0_15px_rgba(239,68,68,0.5)]',
    accent: 'text-red-400',
    borderAccent: 'border-red-500',
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    preview: 'bg-gradient-to-r from-purple-500 to-fuchsia-400',
    swatchBg: 'bg-gradient-to-br from-fuchsia-300 via-purple-500 to-purple-700',
    glow: 'from-purple-600 via-fuchsia-400 to-purple-600',
    conic1: '#a855f7',
    conic2: '#e879f9',
    border: 'border-purple-500/20',
    barFrom: 'from-purple-500',
    barVia: 'via-fuchsia-400',
    barTo: 'to-purple-500',
    barShadow: 'shadow-[0_0_15px_rgba(168,85,247,0.5)]',
    accent: 'text-purple-400',
    borderAccent: 'border-purple-500',
  },
  {
    id: 'blaze',
    label: 'Blaze',
    preview: 'bg-gradient-to-r from-orange-500 to-amber-400',
    swatchBg: 'bg-gradient-to-br from-amber-300 via-orange-500 to-red-600',
    glow: 'from-orange-600 via-amber-400 to-orange-600',
    conic1: '#f97316',
    conic2: '#fbbf24',
    border: 'border-orange-500/20',
    barFrom: 'from-orange-500',
    barVia: 'via-amber-400',
    barTo: 'to-orange-500',
    barShadow: 'shadow-[0_0_15px_rgba(249,115,22,0.5)]',
    accent: 'text-orange-400',
    borderAccent: 'border-orange-500',
  },
  {
    id: 'cherry',
    label: 'Cherry',
    preview: 'bg-gradient-to-r from-pink-400 to-rose-300',
    swatchBg: 'bg-gradient-to-br from-rose-200 via-pink-400 to-rose-500',
    glow: 'from-pink-500 via-rose-300 to-pink-500',
    conic1: '#ec4899',
    conic2: '#fda4af',
    border: 'border-pink-400/20',
    barFrom: 'from-pink-400',
    barVia: 'via-rose-300',
    barTo: 'to-pink-400',
    barShadow: 'shadow-[0_0_15px_rgba(244,114,182,0.5)]',
    accent: 'text-pink-400',
    borderAccent: 'border-pink-400',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    preview: 'bg-gradient-to-r from-slate-600 to-violet-500',
    swatchBg: 'bg-gradient-to-br from-slate-500 via-zinc-800 to-violet-600',
    glow: 'from-slate-600 via-violet-500 to-slate-600',
    conic1: '#64748b',
    conic2: '#8b5cf6',
    border: 'border-violet-500/25',
    barFrom: 'from-slate-500',
    barVia: 'via-violet-400',
    barTo: 'to-slate-500',
    barShadow: 'shadow-[0_0_15px_rgba(139,92,246,0.45)]',
    accent: 'text-violet-400',
    borderAccent: 'border-violet-500',
  },
]

export const SPONSOR_BORDER_THEME_MAP: Record<string, SponsorBorderTheme> = Object.fromEntries(
  SPONSOR_BORDER_THEMES.map((theme) => [theme.id, theme]),
)

export function getSponsorBorderTheme(id?: string | null): SponsorBorderTheme {
  if (id && SPONSOR_BORDER_THEME_MAP[id]) {
    return SPONSOR_BORDER_THEME_MAP[id]
  }
  return SPONSOR_BORDER_THEME_MAP.diamond
}
