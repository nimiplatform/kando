import { BUILTIN_KANDO_MENUS, KANDO_THEMES } from './presets';
import type { GestureLogEntry, KandoMenu, KandoThemeId, PersistedKandoState } from './types';

export const KANDO_STORAGE_KEY = 'kando.nimi.workspace.v1';

export function createDefaultState(): PersistedKandoState {
  return {
    version: 2,
    menus: [...BUILTIN_KANDO_MENUS],
    activeMenuId: BUILTIN_KANDO_MENUS[0]!.id,
    themeId: 'sakura-neon',
    gestureLog: [],
  };
}

function isValidThemeId(value: unknown): value is KandoThemeId {
  return typeof value === 'string' && value in KANDO_THEMES;
}

export function loadPersistedState(storage?: Storage): PersistedKandoState {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);

  if (!targetStorage) {
    return createDefaultState();
  }

  try {
    const raw = targetStorage.getItem(KANDO_STORAGE_KEY);
    if (!raw) return createDefaultState();

    const parsed = JSON.parse(raw) as Partial<PersistedKandoState> | null;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultState();
    }

    const menus: KandoMenu[] =
      Array.isArray(parsed.menus) && parsed.menus.length > 0
        ? (parsed.menus as KandoMenu[])
        : [...BUILTIN_KANDO_MENUS];

    const activeMenuId =
      typeof parsed.activeMenuId === 'string' &&
      menus.some((m) => m.id === parsed.activeMenuId)
        ? parsed.activeMenuId
        : menus[0]!.id;

    const themeId: KandoThemeId = isValidThemeId(parsed.themeId)
      ? parsed.themeId
      : 'sakura-neon';

    const gestureLog: GestureLogEntry[] = Array.isArray(parsed.gestureLog)
      ? (parsed.gestureLog as GestureLogEntry[]).slice(0, 60)
      : [];

    return {
      version: 2,
      menus,
      activeMenuId,
      themeId,
      gestureLog,
    };
  } catch {
    return createDefaultState();
  }
}

export function savePersistedState(
  state: PersistedKandoState,
  storage?: Storage,
): void {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!targetStorage) return;

  try {
    targetStorage.setItem(
      KANDO_STORAGE_KEY,
      JSON.stringify({
        ...state,
        gestureLog: state.gestureLog.slice(0, 60),
      }),
    );
  } catch {
    // Ignore quota or storage restriction errors cleanly.
  }
}

export function resetPersistedState(storage?: Storage): PersistedKandoState {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    targetStorage?.removeItem(KANDO_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors cleanly.
  }
  return createDefaultState();
}
