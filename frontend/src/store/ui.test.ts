import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type UiModule = typeof import('@/store/ui');

/** The sidebar preference must survive the JavaFX WebView's null/throwing
 *  localStorage just like the auth store (shared safeStorage). */
describe('ui store (sidebar)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function loadStore(): Promise<UiModule['useUiStore']> {
    const mod = await import('@/store/ui');
    return mod.useUiStore;
  }

  it('toggles and sets sidebarCollapsed, starting expanded', async () => {
    vi.stubGlobal('window', { localStorage: null });
    const useUiStore = await loadStore();

    expect(useUiStore.getState().sidebarCollapsed).toBe(false);
    useUiStore.getState().toggleSidebar();
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
    useUiStore.getState().toggleSidebar();
    expect(useUiStore.getState().sidebarCollapsed).toBe(false);
    useUiStore.getState().setSidebarCollapsed(true);
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
  });

  it('does not throw when localStorage access throws', async () => {
    const throwingWindow: Record<string, unknown> = {};
    Object.defineProperty(throwingWindow, 'localStorage', {
      get() { throw new Error('storage blocked'); },
    });
    vi.stubGlobal('window', throwingWindow);
    const useUiStore = await loadStore();

    expect(() => useUiStore.getState().toggleSidebar()).not.toThrow();
    expect(useUiStore.getState().sidebarCollapsed).toBe(true);
  });
});
