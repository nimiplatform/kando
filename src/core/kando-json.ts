import { createKandoId } from './menu-tree';
import type { ActionKind, KandoMenu, WedgeItem } from './types';

export const KANDO_SCHEMA_VERSION = '3.1.0';

interface KandoV2MacroEvent {
  readonly type: 'keyDown' | 'keyUp';
  readonly delay: number;
  readonly key: string;
}

type KandoV2WorkflowAction =
  | { readonly type: 'execute-command'; readonly command: string; readonly detached: boolean; readonly isolated: boolean }
  | { readonly type: 'simulate-hotkey'; readonly hotkey: string }
  | { readonly type: 'open-uri'; readonly uri: string }
  | { readonly type: 'execute-macro'; readonly macro: readonly KandoV2MacroEvent[] };

interface KandoV2Workflow {
  readonly quickSelectKey?: string;
  readonly actions: readonly KandoV2WorkflowAction[];
}

interface KandoV2ChildItem {
  readonly type: 'button' | 'submenu';
  readonly name: string;
  readonly icon: string;
  readonly iconTheme: string;
  readonly angle?: number;
  readonly accentColor?: string;
  readonly selectWorkflow?: KandoV2Workflow;
  readonly children?: readonly KandoV2ChildItem[];
}

interface KandoV2RootItem {
  readonly type: 'root';
  readonly name: string;
  readonly icon: string;
  readonly iconTheme: string;
  readonly children: readonly KandoV2ChildItem[];
}

export interface KandoV2MenuRecord {
  readonly root: KandoV2RootItem;
  readonly shortcut: string;
  readonly shortcutID: string;
  readonly useFixedPosition: boolean;
  readonly fixedMenuPosition: { readonly x: number; readonly y: number };
  readonly anchored: boolean;
  readonly hoverMode: boolean;
  readonly tags: readonly string[];
  readonly description?: string;
  readonly accentColor?: string;
}

export interface KandoV2MenusFile {
  readonly version: string;
  readonly menus: readonly KandoV2MenuRecord[];
  readonly collections: readonly {
    readonly name: string;
    readonly icon: string;
    readonly iconTheme: string;
    readonly tags: readonly string[];
  }[];
}

function macroStringToEvents(macro: string): KandoV2MacroEvent[] {
  const steps = macro
    .split(/->|→|,/)
    .map((step) => step.trim())
    .filter((step) => step.length > 0 && !/^wait\b/iu.test(step));

  const events: KandoV2MacroEvent[] = [];
  for (const key of steps.length > 0 ? steps : ['Enter']) {
    events.push({ type: 'keyDown', delay: 20, key });
    events.push({ type: 'keyUp', delay: 10, key });
  }
  return events;
}

function macroEventsToString(events: unknown): string {
  if (!Array.isArray(events)) return 'Ctrl+C -> Ctrl+V';
  const keys: string[] = [];
  for (const entry of events) {
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      if (rec.type === 'keyDown' && typeof rec.key === 'string' && rec.key.trim()) {
        keys.push(rec.key.trim());
      }
    }
  }
  return keys.length > 0 ? keys.join(' -> ') : 'Ctrl+C -> Ctrl+V';
}

function wedgeToKandoV2Child(item: WedgeItem): KandoV2ChildItem {
  if (item.kind === 'submenu') {
    return {
      type: 'submenu',
      name: item.name,
      icon: item.icon,
      iconTheme: 'emoji',
      ...(typeof item.angle === 'number' ? { angle: item.angle } : {}),
      ...(item.accentColor ? { accentColor: item.accentColor } : {}),
      children: (item.children ?? []).map(wedgeToKandoV2Child),
    };
  }

  let action: KandoV2WorkflowAction;
  switch (item.kind) {
    case 'command':
      action = {
        type: 'execute-command',
        command: item.command?.trim() || 'echo "Kando"',
        detached: true,
        isolated: false,
      };
      break;
    case 'uri':
      action = {
        type: 'open-uri',
        uri: item.uri?.trim() || 'https://kando.menu/',
      };
      break;
    case 'macro':
      action = {
        type: 'execute-macro',
        macro: macroStringToEvents(item.macro ?? 'Ctrl+C -> Ctrl+V'),
      };
      break;
    case 'hotkey':
    default:
      action = {
        type: 'simulate-hotkey',
        hotkey: item.shortcut?.trim() || 'Ctrl+Shift+K',
      };
      break;
  }

  return {
    type: 'button',
    name: item.name,
    icon: item.icon,
    iconTheme: 'emoji',
    ...(typeof item.angle === 'number' ? { angle: item.angle } : {}),
    ...(item.accentColor ? { accentColor: item.accentColor } : {}),
    selectWorkflow: {
      ...(item.quickSelectKey ? { quickSelectKey: item.quickSelectKey } : {}),
      actions: [action],
    },
  };
}

export function menuToKandoV2Record(menu: KandoMenu): KandoV2MenuRecord {
  return {
    root: {
      type: 'root',
      name: menu.name,
      icon: menu.icon,
      iconTheme: 'emoji',
      children: menu.children.map(wedgeToKandoV2Child),
    },
    shortcut: menu.shortcut,
    shortcutID: menu.id,
    useFixedPosition: menu.centered,
    fixedMenuPosition: { x: 0.5, y: 0.5 },
    anchored: false,
    hoverMode: menu.hoverMode,
    tags: [...menu.tags],
    description: menu.description,
    accentColor: menu.accentColor,
  };
}

/** Exports menus as an authentic Kando v2 `menus.json` document. */
export function exportKandoMenusJson(menus: readonly KandoMenu[]): string {
  const uniqueTags = [...new Set(menus.flatMap((m) => m.tags))].slice(0, 12);
  const payload: KandoV2MenusFile = {
    version: KANDO_SCHEMA_VERSION,
    menus: menus.map(menuToKandoV2Record),
    collections: [
      {
        name: 'Favorites',
        icon: '🌸',
        iconTheme: 'emoji',
        tags: uniqueTags.length > 0 ? uniqueTags : ['custom'],
      },
    ],
  };
  return JSON.stringify(payload, null, 2);
}

/** Exports a single menu using Kando v2's exported-menu envelope `{ version, menu }`. */
export function exportSingleMenuJson(menu: KandoMenu): string {
  return JSON.stringify(
    {
      version: KANDO_SCHEMA_VERSION,
      menu: menuToKandoV2Record(menu),
    },
    null,
    2,
  );
}

function sanitizeAngle(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return ((Math.round(value) % 360) + 360) % 360;
}

function sanitizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/u.test(trimmed) ? trimmed : undefined;
}

function pickIcon(rawIcon: unknown, fallback: string): string {
  if (typeof rawIcon !== 'string') return fallback;
  const trimmed = rawIcon.trim();
  if (!trimmed) return fallback;
  // Convert plain material icon names to readable emoji fallbacks when importing desktop Kando files.
  if (/^[a-z0-9_-]{3,}$/iu.test(trimmed)) {
    const map: Record<string, string> = {
      terminal: '💻',
      code: '⚡',
      folder: '📂',
      apps: '🧩',
      settings: '⚙️',
      favorite: '🌸',
      search: '🔍',
      public: '🌐',
      play_arrow: '▶️',
      music_note: '🎵',
      content_copy: '📋',
      brush: '🖌️',
    };
    return map[trimmed.toLowerCase()] ?? fallback;
  }
  return trimmed.slice(0, 6);
}

function parseImportedItem(raw: unknown, depth = 0): WedgeItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || depth > 5) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  const name =
    typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim().slice(0, 48) : 'Untitled';
  const rawType = typeof rec.type === 'string' ? rec.type.toLowerCase() : '';
  const angle = sanitizeAngle(rec.angle);
  const accentColor = sanitizeHexColor(rec.accentColor);

  // Submenu (v1 or v2)
  if (rawType === 'submenu' || (Array.isArray(rec.children) && rec.children.length > 0 && rawType !== 'button')) {
    const rawChildren = Array.isArray(rec.children) ? rec.children : [];
    const children = rawChildren
      .map((child) => parseImportedItem(child, depth + 1))
      .filter((child): child is WedgeItem => child !== null)
      .slice(0, 12);

    return {
      id: createKandoId('wedge'),
      name,
      icon: pickIcon(rec.icon, '📂'),
      kind: 'submenu',
      ...(angle !== undefined ? { angle } : {}),
      ...(accentColor ? { accentColor } : {}),
      ...(typeof rec.quickSelectKey === 'string' && rec.quickSelectKey.trim()
        ? { quickSelectKey: rec.quickSelectKey.trim().slice(0, 1) }
        : {}),
      children,
    };
  }

  let kind: ActionKind = 'hotkey';
  let command: string | undefined;
  let shortcut: string | undefined;
  let uri: string | undefined;
  let macro: string | undefined;
  let quickSelectKey: string | undefined =
    typeof rec.quickSelectKey === 'string' && rec.quickSelectKey.trim()
      ? rec.quickSelectKey.trim().slice(0, 1)
      : undefined;

  // Kando v2 selectWorkflow.actions[]
  if (rec.selectWorkflow && typeof rec.selectWorkflow === 'object') {
    const wf = rec.selectWorkflow as Record<string, unknown>;
    if (!quickSelectKey && typeof wf.quickSelectKey === 'string' && wf.quickSelectKey.trim()) {
      quickSelectKey = wf.quickSelectKey.trim().slice(0, 1);
    }
    const actions = Array.isArray(wf.actions) ? wf.actions : [];
    const firstAction = actions.find(
      (a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'),
    );
    if (firstAction) {
      const aType = typeof firstAction.type === 'string' ? firstAction.type : '';
      if (aType === 'execute-command') {
        kind = 'command';
        command = typeof firstAction.command === 'string' ? firstAction.command : 'echo "Kando"';
      } else if (aType === 'open-uri') {
        kind = 'uri';
        uri = typeof firstAction.uri === 'string' ? firstAction.uri : 'https://kando.menu/';
      } else if (aType === 'execute-macro') {
        kind = 'macro';
        macro = macroEventsToString(firstAction.macro);
      } else if (aType === 'simulate-hotkey') {
        kind = 'hotkey';
        shortcut = typeof firstAction.hotkey === 'string' ? firstAction.hotkey : 'Ctrl+Shift+K';
      } else if (aType === 'open-file') {
        kind = 'uri';
        uri = typeof firstAction.path === 'string' ? firstAction.path : 'file:///';
      } else if (aType === 'set-clipboard') {
        kind = 'command';
        command =
          typeof firstAction.text === 'string'
            ? `clipboard: ${firstAction.text}`
            : 'clipboard: (empty)';
      }
    }
  } else {
    // Kando v1 item format (`type: 'command' | 'hotkey' | 'uri' | 'macro'`, `data: {...}`)
    const data =
      rec.data && typeof rec.data === 'object' ? (rec.data as Record<string, unknown>) : {};
    if (rawType === 'command' || typeof rec.command === 'string') {
      kind = 'command';
      command =
        typeof data.command === 'string'
          ? data.command
          : typeof rec.command === 'string'
            ? rec.command
            : 'echo "Kando"';
    } else if (rawType === 'uri' || typeof rec.uri === 'string') {
      kind = 'uri';
      uri =
        typeof data.uri === 'string'
          ? data.uri
          : typeof rec.uri === 'string'
            ? rec.uri
            : 'https://kando.menu/';
    } else if (rawType === 'macro' || typeof rec.macro === 'string') {
      kind = 'macro';
      macro =
        typeof rec.macro === 'string'
          ? rec.macro
          : macroEventsToString(data.macro);
    } else {
      kind = 'hotkey';
      shortcut =
        typeof data.hotkey === 'string'
          ? data.hotkey
          : typeof rec.shortcut === 'string'
            ? rec.shortcut
            : 'Ctrl+Shift+K';
    }
  }

  return {
    id: createKandoId('wedge'),
    name,
    icon: pickIcon(rec.icon, kind === 'command' ? '💻' : kind === 'uri' ? '🔗' : kind === 'macro' ? '✨' : '⌨️'),
    kind,
    ...(angle !== undefined ? { angle } : {}),
    ...(accentColor ? { accentColor } : {}),
    ...(quickSelectKey ? { quickSelectKey } : {}),
    ...(command !== undefined ? { command } : {}),
    ...(shortcut !== undefined ? { shortcut } : {}),
    ...(uri !== undefined ? { uri } : {}),
    ...(macro !== undefined ? { macro } : {}),
  };
}

function parseSingleImportedMenu(raw: unknown): KandoMenu | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;

  // Support both Kando `{ root: { name, icon, children } }` and flat `{ name, icon, children }`.
  const rootObj =
    rec.root && typeof rec.root === 'object' && !Array.isArray(rec.root)
      ? (rec.root as Record<string, unknown>)
      : rec;

  const rawChildren = Array.isArray(rootObj.children) ? rootObj.children : null;
  if (!rawChildren) return null;

  const children = rawChildren
    .map((child) => parseImportedItem(child, 0))
    .filter((child): child is WedgeItem => child !== null)
    .slice(0, 12);

  if (children.length === 0) return null;

  const name =
    typeof rootObj.name === 'string' && rootObj.name.trim()
      ? rootObj.name.trim().slice(0, 64)
      : 'Imported Radial Menu';

  const tags = Array.isArray(rec.tags)
    ? rec.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 24))
        .slice(0, 8)
    : ['imported'];

  return {
    id: createKandoId('menu'),
    name,
    icon: pickIcon(rootObj.icon, '🌸'),
    shortcut:
      typeof rec.shortcut === 'string' && rec.shortcut.trim()
        ? rec.shortcut.trim().slice(0, 40)
        : 'Ctrl+Alt+M',
    description:
      typeof rec.description === 'string' && rec.description.trim()
        ? rec.description.trim().slice(0, 240)
        : `Imported Kando menu with ${children.length} top-level wedges.`,
    tags,
    accentColor: sanitizeHexColor(rec.accentColor) ?? '#ec4899',
    centered: Boolean(rec.useFixedPosition ?? rec.centered ?? true),
    hoverMode: Boolean(rec.hoverMode ?? false),
    source: 'imported',
    children,
  };
}

export interface KandoImportResult {
  readonly menus: readonly KandoMenu[];
  readonly detectedVersion: string;
}

/**
 * Parses and validates authentic Kando v1/v2 `menus.json`, single exported menu
 * JSON (`{ version, menu }`), or an array of menus.
 */
export function importKandoMenusJson(jsonText: string): KandoImportResult {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    throw new Error('JSON input is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON syntax. Please paste or upload a valid Kando menus.json file.');
  }

  let detectedVersion = KANDO_SCHEMA_VERSION;
  let candidates: unknown[] = [];

  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.version === 'string' && obj.version.trim()) {
      detectedVersion = obj.version.trim();
    }
    if (Array.isArray(obj.menus)) {
      candidates = obj.menus;
    } else if (obj.menu && typeof obj.menu === 'object') {
      candidates = [obj.menu];
    } else if (obj.root && typeof obj.root === 'object') {
      candidates = [obj];
    }
  }

  const menus = candidates
    .map((candidate) => parseSingleImportedMenu(candidate))
    .filter((menu): menu is KandoMenu => menu !== null);

  if (menus.length === 0) {
    throw new Error(
      'No valid Kando menus were found. Expected a Kando menus.json (`{ menus: [...] }`) or exported menu (`{ menu: { root: { children: [...] } } }`).',
    );
  }

  return { menus, detectedVersion };
}
