import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTs } from './helpers.mjs';

const {
  DEFAULT_THEME, THEME_PRESETS, resolveTheme, resolveThemePresetId, themeVariables, presetTheme,
} = await loadTs('src/theme.ts');

const variableNames = Object.keys(themeVariables(DEFAULT_THEME));

function presetSettings(preset) {
  return {
    themePreset: preset.id,
    themeBackground: preset.tokens.background,
    themePrimary: preset.tokens.surface,
    themeSecondary: preset.tokens.surfaceSecondary,
    themeAccent: preset.tokens.accent,
  };
}

function luminance(hex) {
  const channel = (i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme presets', () => {
  for (const preset of THEME_PRESETS) {
    it(`${preset.id} sets every theme variable`, () => {
      const vars = themeVariables(resolveTheme(presetSettings(preset)));
      assert.deepEqual(Object.keys(vars), variableNames);
      for (const name of variableNames) assert.ok(vars[name], `${preset.id} leaves ${name} empty`);
      assert.equal(vars['--color-bg'], preset.tokens.background.toUpperCase());
      assert.equal(vars['--color-accent'], preset.tokens.accent.toUpperCase());
    });
  }

  it('presets with only four colours keep the default text, border and font', () => {
    const theme = resolveTheme(presetSettings(THEME_PRESETS.find((p) => p.id === 'onyx')));
    for (const key of ['text', 'textSecondary', 'textMuted', 'border', 'onAccent', 'font']) {
      assert.equal(theme[key], DEFAULT_THEME[key]);
    }
  });

  it('slashdir meets 4.5:1 for text, muted and on-accent', () => {
    const theme = presetTheme(THEME_PRESETS.find((p) => p.id === 'slashdir'));
    assert.ok(contrast(theme.text, theme.background) >= 4.5);
    assert.ok(contrast(theme.textMuted, theme.surfaceSecondary) >= 4.5);
    assert.ok(contrast(theme.onAccent, theme.accent) >= 4.5);
    assert.equal(theme.font, 'Sora, system-ui, sans-serif');
  });
});

describe('resolveTheme', () => {
  it('falls back to defaults for missing or invalid settings', () => {
    assert.deepEqual(resolveTheme(undefined), DEFAULT_THEME);
    assert.deepEqual(resolveTheme({}), DEFAULT_THEME);
    assert.deepEqual(resolveTheme({ themeBackground: 'nope', themeAccent: '#12', themePreset: 'missing' }), DEFAULT_THEME);
  });

  it('loads old settings with four colours and no preset id', () => {
    const theme = resolveTheme({ themeBackground: '#110f1a', themePrimary: '181525', themeSecondary: '#221E33', themeAccent: '#B49BFF' });
    assert.equal(resolveThemePresetId({ themeBackground: '#110f1a', themePrimary: '181525', themeSecondary: '#221E33', themeAccent: '#B49BFF' }), 'slashdir');
    assert.equal(theme.text, '#ECE8F7');
    assert.equal(theme.background, '#110F1A');
  });

  it('keeps custom colours that match no preset on default tokens', () => {
    const theme = resolveTheme({ themeBackground: '#010203', themePrimary: '#040506', themeSecondary: '#070809', themeAccent: '#0A0B0C' });
    assert.equal(theme.background, '#010203');
    assert.equal(theme.accent, '#0A0B0C');
    assert.equal(theme.text, DEFAULT_THEME.text);
  });

  it('keeps the chosen preset tokens when a colour is customised afterwards', () => {
    const theme = resolveTheme({ ...presetSettings(THEME_PRESETS.find((p) => p.id === 'slashdir')), themeAccent: '#FF0000' });
    assert.equal(theme.accent, '#FF0000');
    assert.equal(theme.onAccent, '#110F1A');
  });
});

describe('feed.css defaults', () => {
  it('match the default theme', () => {
    const css = readFileSync(new URL('../stashgifs/app/assets/feed.css', import.meta.url), 'utf8');
    const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
    for (const [name, value] of Object.entries(themeVariables(DEFAULT_THEME))) {
      const match = rootBlock.match(new RegExp(`${name}:\\s*([^;]+);`));
      assert.ok(match, `feed.css :root is missing ${name}`);
      assert.equal(match[1].trim(), value, `feed.css ${name}`);
    }
  });
});
