import type { Settings } from '../types/settings';
import { logException } from './logger';
import { loadSettings, saveSettings } from './storage';

type Theme = 'light' | 'dark' | 'sepia';

const THEMES: Theme[] = ['light', 'dark', 'sepia'];
const THEME_ICONS: Record<Theme, string> = {
  light: '☀️',
  dark: '🌙',
  sepia: '📖',
};

const darkMode = window.matchMedia?.('(prefers-color-scheme: dark)');

function displayTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const sbTheme = document.getElementById('sb-theme');
  if (sbTheme) sbTheme.textContent = THEME_ICONS[theme];
}

function displaySystemTheme() {
  displayTheme(darkMode?.matches ? 'dark' : 'light');
}

export function setTheme(theme: string, followSystem = false) {
  // Cache only the manual choice so a system change never replaces sepia.
  const manual = THEMES.find(value => value === theme) ?? 'light';
  localStorage.setItem('markflow-theme', manual);
  if (followSystem && darkMode) {
    if (darkMode.addEventListener) darkMode.addEventListener('change', displaySystemTheme);
    else darkMode.addListener(displaySystemTheme);
    displaySystemTheme();
  } else {
    if (darkMode?.removeEventListener) darkMode.removeEventListener('change', displaySystemTheme);
    else darkMode?.removeListener(displaySystemTheme);
    displayTheme(manual);
  }
}

async function saveManualTheme(theme: Theme) {
  try {
    // The menu can be used before the settings cache is populated.
    await loadSettings();
    await saveSettings({ theme, followSystemTheme: false });
  } catch (error) {
    logException('theme', 'Failed to save manual theme', error);
  }
}

// Rapid clicks should repaint immediately, but finish writing in click order.
export const cycleTheme = (() => {
  let pending = Promise.resolve();
  return () => {
    const idx = THEMES.indexOf((document.documentElement.dataset.theme ?? 'light') as Theme);
    const theme = THEMES[(idx + 1) % THEMES.length];
    setTheme(theme);
    pending = pending.then(() => saveManualTheme(theme));
    return pending;
  };
})();

export function initTheme(settings?: Pick<Settings, 'theme' | 'followSystemTheme'>) {
  // Older versions persisted status-bar choices only in local storage.
  const cached = localStorage.getItem('markflow-theme');
  const saved = THEMES.find(value => value === cached);
  if (saved && !settings?.followSystemTheme) {
    setTheme(saved);
  } else if (settings) {
    setTheme(settings.theme, settings.followSystemTheme);
  }
}
