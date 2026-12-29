import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { loadSettings, saveSettings } = vi.hoisted(() => ({
  loadSettings: vi.fn().mockResolvedValue({}),
  saveSettings: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../storage', () => ({ loadSettings, saveSettings }));

function mockSystemTheme() {
  const query = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal('matchMedia', vi.fn(() => query));
  return (dark: boolean) => {
    query.matches = dark;
    query.dispatchEvent(new Event('change'));
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  document.body.innerHTML = '<span id="sb-theme"></span>';
});

afterEach(() => {
  localStorage.removeItem('markflow-theme');
  document.documentElement.removeAttribute('data-theme');
  vi.unstubAllGlobals();
});

describe('system theme', () => {
  it('follows system changes on startup without replacing the manual theme', async () => {
    const change = mockSystemTheme();
    const { initTheme, setTheme } = await import('../theme');
    localStorage.setItem('markflow-theme', 'sepia');
    initTheme();
    expect(document.documentElement.dataset.theme).toBe('sepia');

    initTheme({ theme: 'sepia', followSystemTheme: true });
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.getElementById('sb-theme')!.textContent).toBe('🌙');
    setTheme('sepia', true);
    change(false);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.getElementById('sb-theme')!.textContent).toBe('☀️');
    expect(localStorage.getItem('markflow-theme')).toBe('sepia');

    setTheme('sepia', false);
    change(true);
    expect(document.documentElement.dataset.theme).toBe('sepia');
    expect(document.getElementById('sb-theme')!.textContent).toBe('📖');
  });

  it('keeps the manual theme when matchMedia is unavailable', async () => {
    vi.stubGlobal('matchMedia', undefined);
    const { initTheme } = await import('../theme');
    initTheme({ theme: 'sepia', followSystemTheme: true });
    expect(document.documentElement.dataset.theme).toBe('sepia');
  });

  it('preserves a manual choice made by the old status bar, which only updated local storage', async () => {
    const { initTheme } = await import('../theme');
    localStorage.setItem('markflow-theme', 'sepia');
    initTheme();
    initTheme({ theme: 'light', followSystemTheme: false });
    expect(document.documentElement.dataset.theme).toBe('sepia');
    expect(localStorage.getItem('markflow-theme')).toBe('sepia');
  });

  it('subscribes and unsubscribes on WebViews with only the legacy listener API', async () => {
    const listeners = new Set<() => void>();
    const query = {
      matches: false,
      addListener: (fn: () => void) => listeners.add(fn),
      removeListener: (fn: () => void) => listeners.delete(fn),
    };
    vi.stubGlobal('matchMedia', () => query);
    const { setTheme } = await import('../theme');
    setTheme('sepia', true);
    expect(document.documentElement.dataset.theme).toBe('light');
    query.matches = true;
    listeners.forEach(fn => fn());
    expect(document.documentElement.dataset.theme).toBe('dark');
    setTheme('sepia', false);
    expect(listeners.size).toBe(0);
  });

  it('cycles from the visible theme and saves a manual choice', async () => {
    const change = mockSystemTheme();
    const { setTheme, cycleTheme } = await import('../theme');
    setTheme('light', true);
    await cycleTheme();
    change(false);
    expect(document.documentElement.dataset.theme).toBe('sepia');
    expect(saveSettings).toHaveBeenCalledWith({ theme: 'sepia', followSystemTheme: false });
  });

  it('paints rapid clicks immediately and saves them in order', async () => {
    const { setTheme, cycleTheme } = await import('../theme');
    let finish!: () => void;
    saveSettings.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve; }));
    setTheme('light');
    const first = cycleTheme();
    const second = cycleTheme();
    expect(document.documentElement.dataset.theme).toBe('sepia');
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalledOnce());
    expect(saveSettings).toHaveBeenCalledWith({ theme: 'dark', followSystemTheme: false });
    finish();
    await Promise.all([first, second]);
    expect(saveSettings).toHaveBeenLastCalledWith({ theme: 'sepia', followSystemTheme: false });
  });
});
