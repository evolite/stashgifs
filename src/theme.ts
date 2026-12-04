export interface ThemeTokens {
  background: string;
  surface: string;
  surfaceSecondary: string;
  accent: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  surfaceHover: string;
  iconInactive: string;
  iconActive: string;
  onAccent: string;
  danger: string;
  success: string;
  font: string;
}

export type ThemePresetTokens = Pick<ThemeTokens, 'background' | 'surface' | 'surfaceSecondary' | 'accent'> & Partial<ThemeTokens>;

export interface ThemePreset {
  id: string;
  label: string;
  tokens: ThemePresetTokens;
}

export interface ThemeSettings {
  themePreset?: string;
  themeBackground?: string;
  themePrimary?: string;
  themeSecondary?: string;
  themeAccent?: string;
}

export const DEFAULT_THEME: ThemeTokens = {
  background: '#1F2A33',
  surface: '#2C3B46',
  surfaceSecondary: '#24323C',
  accent: '#4FA3D1',
  text: '#E6EEF4',
  textSecondary: '#B4C0C9',
  textMuted: '#8A99A6',
  border: '#3A4A55',
  surfaceHover: '#324351',
  iconInactive: '#9FB0BC',
  iconActive: '#E6EEF4',
  onAccent: '#111111',
  danger: '#E85C5C',
  success: '#2ECC71',
  font: '"Manrope", "Space Grotesk", "Sora", system-ui, -apple-system, "Segoe UI", sans-serif',
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default',
    label: 'Stash Default',
    tokens: {
      background: DEFAULT_THEME.background,
      surface: DEFAULT_THEME.surface,
      surfaceSecondary: DEFAULT_THEME.surfaceSecondary,
      accent: DEFAULT_THEME.accent,
    },
  },
  {
    id: 'rounded-yellow',
    label: 'Rounded Yellow',
    tokens: { background: '#101118', surface: '#1F282C', surfaceSecondary: '#30404D', accent: '#CFAD0B' },
  },
  {
    id: 'slashdir',
    label: 'slashdir',
    tokens: {
      background: '#110F1A',
      surface: '#181525',
      surfaceSecondary: '#221E33',
      accent: '#B49BFF',
      text: '#ECE8F7',
      textSecondary: '#A39CBD',
      textMuted: '#A39CBD',
      border: '#322C4A',
      surfaceHover: '#221E33',
      iconInactive: '#A39CBD',
      iconActive: '#ECE8F7',
      onAccent: '#110F1A',
      danger: '#FF7B8F',
      success: '#5ED3A0',
      font: 'Sora, system-ui, sans-serif',
    },
  },
  {
    id: 'amoled',
    label: 'AMOLED',
    tokens: { background: '#000000', surface: '#000000', surfaceSecondary: '#000000', accent: '#4FA3D1' },
  },
  {
    id: 'onyx',
    label: 'ONYX',
    tokens: { background: '#121212', surface: '#2A2A2A', surfaceSecondary: '#343B41', accent: '#ED6492' },
  },
  {
    id: 'refract-lite',
    label: 'Refract Lite',
    tokens: { background: '#0A0A0A', surface: '#111111', surfaceSecondary: '#1C1C1C', accent: '#F97316' },
  },
];

export function normalizeHexColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return /^#[0-9a-fA-F]{6}$/.test(normalized) ? normalized.toUpperCase() : fallback;
}

export function toRgba(hex: string, alpha: number): string {
  const normalized = normalizeHexColor(hex, '#000000');
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function darkenHex(hex: string, fraction: number): string {
  const value = normalizeHexColor(hex, '#000000').slice(1);
  const channel = (start: number) => Math.round(Number.parseInt(value.slice(start, start + 2), 16) * (1 - fraction))
    .toString(16)
    .padStart(2, '0');
  return `#${channel(0)}${channel(2)}${channel(4)}`.toUpperCase();
}

export function findThemePreset(id: string | undefined): ThemePreset | undefined {
  return id ? THEME_PRESETS.find((preset) => preset.id === id) : undefined;
}

export function findPresetByColors(colors: Pick<ThemeTokens, 'background' | 'surface' | 'surfaceSecondary' | 'accent'>): ThemePreset | undefined {
  const keys = ['background', 'surface', 'surfaceSecondary', 'accent'] as const;
  return THEME_PRESETS.find((preset) =>
    keys.every((key) => preset.tokens[key].toUpperCase() === colors[key].toUpperCase())
  );
}

export function presetTheme(preset: ThemePreset): ThemeTokens {
  return { ...DEFAULT_THEME, ...preset.tokens };
}

function savedColors(settings: ThemeSettings) {
  return {
    background: normalizeHexColor(settings.themeBackground, DEFAULT_THEME.background),
    surface: normalizeHexColor(settings.themePrimary, DEFAULT_THEME.surface),
    surfaceSecondary: normalizeHexColor(settings.themeSecondary, DEFAULT_THEME.surfaceSecondary),
    accent: normalizeHexColor(settings.themeAccent, DEFAULT_THEME.accent),
  };
}

export function resolveThemePresetId(settings: ThemeSettings | null | undefined): string | undefined {
  const saved = settings ?? {};
  return (findThemePreset(saved.themePreset) ?? findPresetByColors(savedColors(saved)))?.id;
}

export function resolveTheme(settings: ThemeSettings | null | undefined): ThemeTokens {
  const saved = settings ?? {};
  const preset = findThemePreset(resolveThemePresetId(saved));
  return { ...(preset ? presetTheme(preset) : DEFAULT_THEME), ...savedColors(saved) };
}

export function themeVariables(tokens: ThemeTokens): Record<string, string> {
  return {
    '--color-bg': tokens.background,
    '--color-surface': tokens.surface,
    '--color-surface-secondary': tokens.surfaceSecondary,
    '--color-surface-hover': tokens.surfaceHover,
    '--color-bg-overlay': toRgba(tokens.background, 0.96),
    '--color-overlay-muted': toRgba(tokens.surfaceSecondary, 0.96),
    '--color-accent': tokens.accent,
    '--color-accent-strong': darkenHex(tokens.accent, 0.15),
    '--color-accent-weak': toRgba(tokens.accent, 0.18),
    '--color-accent-weaker': toRgba(tokens.accent, 0.1),
    '--color-on-accent': tokens.onAccent,
    '--color-text-primary': tokens.text,
    '--color-text-secondary': tokens.textSecondary,
    '--color-text-muted': tokens.textMuted,
    '--color-separator': tokens.border,
    '--color-icon-inactive': tokens.iconInactive,
    '--color-icon-active': tokens.iconActive,
    '--color-danger': tokens.danger,
    '--color-success': tokens.success,
    '--font-family': tokens.font,
  };
}

export function applyTheme(tokens: ThemeTokens, root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(themeVariables(tokens))) {
    root.style.setProperty(name, value);
  }
  root.style.backgroundColor = tokens.background;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', tokens.background);
  root.dataset.stashgifsThemeReady = 'true';
}
