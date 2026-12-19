import type { ActionKind, KandoMenu, LeafActionKind, WedgeItem } from './types';

let idCounter = 0;

export function createKandoId(prefix = 'kd'): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function getWedgeActionPayload(item: WedgeItem): string {
  switch (item.kind) {
    case 'command':
      return item.command?.trim() || 'echo "Kando command"';
    case 'hotkey':
      return item.shortcut?.trim() || 'Ctrl+Shift+K';
    case 'uri':
      return item.uri?.trim() || 'https://kando.menu/';
    case 'macro':
      return item.macro?.trim() || 'Ctrl+C -> Ctrl+V';
    case 'submenu':
      return `${item.children?.length ?? 0} sub-wedges`;
  }
}

export function getActionKindLabel(kind: ActionKind): string {
  switch (kind) {
    case 'command':
      return 'Command';
    case 'hotkey':
      return 'Hotkey';
    case 'uri':
      return 'URI / Link';
    case 'macro':
      return 'Macro';
    case 'submenu':
      return 'Submenu';
  }
}

export function getActionKindShortCode(kind: ActionKind): string {
  switch (kind) {
    case 'command':
      return 'CMD';
    case 'hotkey':
      return 'KEY';
    case 'uri':
      return 'URI';
    case 'macro':
      return 'MAC';
    case 'submenu':
      return 'SUB';
  }
}

export function createWedgeItem(
  partial: Partial<WedgeItem> & { readonly name?: string; readonly kind?: ActionKind } = {},
): WedgeItem {
  const kind: ActionKind = partial.kind ?? 'hotkey';
  const base: WedgeItem = {
    id: partial.id ?? createKandoId('wedge'),
    name: partial.name?.trim() || (kind === 'submenu' ? 'New Submenu' : 'New Action'),
    icon: partial.icon?.trim() || (kind === 'submenu' ? '📂' : '⚡'),
    kind,
    ...(typeof partial.angle === 'number' && Number.isFinite(partial.angle)
      ? { angle: ((Math.round(partial.angle) % 360) + 360) % 360 }
      : {}),
    ...(partial.accentColor ? { accentColor: partial.accentColor } : {}),
    ...(partial.quickSelectKey ? { quickSelectKey: partial.quickSelectKey.slice(0, 1) } : {}),
    ...(kind === 'command'
      ? { command: partial.command ?? 'echo "Hello from Kando"' }
      : {}),
    ...(kind === 'hotkey'
      ? { shortcut: partial.shortcut ?? 'Ctrl+Shift+K' }
      : {}),
    ...(kind === 'uri'
      ? { uri: partial.uri ?? 'https://kando.menu/' }
      : {}),
    ...(kind === 'macro'
      ? { macro: partial.macro ?? 'Ctrl+C -> Tab -> Ctrl+V' }
      : {}),
    ...(kind === 'submenu'
      ? { children: partial.children ? [...partial.children] : [] }
      : {}),
  };
  return base;
}

export function createBlankMenu(name = 'Custom Radial Menu'): KandoMenu {
  return {
    id: createKandoId('menu'),
    name: name.trim() || 'Custom Radial Menu',
    icon: '🌸',
    shortcut: 'Ctrl+Alt+K',
    description: 'Custom radial pie menu created in Kando Studio.',
    tags: ['custom'],
    accentColor: '#ec4899',
    centered: true,
    hoverMode: false,
    source: 'custom',
    children: [
      createWedgeItem({
        name: 'Quick Command',
        icon: '💻',
        kind: 'command',
        command: 'echo "Kando Ready"',
        accentColor: '#38bdf8',
        quickSelectKey: '1',
      }),
      createWedgeItem({
        name: 'Palette Hotkey',
        icon: '🔍',
        kind: 'hotkey',
        shortcut: 'Ctrl+Shift+P',
        accentColor: '#a855f7',
        quickSelectKey: '2',
      }),
      createWedgeItem({
        name: 'Open Docs',
        icon: '🔗',
        kind: 'uri',
        uri: 'https://kando.menu/',
        accentColor: '#10b981',
        quickSelectKey: '3',
      }),
      createWedgeItem({
        name: 'Workflow Submenu',
        icon: '✨',
        kind: 'submenu',
        accentColor: '#ec4899',
        quickSelectKey: '4',
        children: [
          createWedgeItem({
            name: 'Format Macro',
            icon: '📐',
            kind: 'macro',
            macro: 'Alt+Shift+F -> Ctrl+S',
            accentColor: '#f59e0b',
            quickSelectKey: '1',
          }),
          createWedgeItem({
            name: 'Save All',
            icon: '💾',
            kind: 'hotkey',
            shortcut: 'Ctrl+K S',
            accentColor: '#38bdf8',
            quickSelectKey: '2',
          }),
        ],
      }),
    ],
  };
}

export interface BreadcrumbNode {
  readonly id: string | null;
  readonly name: string;
  readonly icon: string;
}

export interface MenuLevelView {
  readonly parentId: string | null;
  readonly parentName: string;
  readonly parentIcon: string;
  readonly items: readonly WedgeItem[];
  readonly breadcrumbs: readonly BreadcrumbNode[];
  readonly depth: number;
}

/** Resolves the active radial ring level and breadcrumbs for a submenu path of wedge IDs. */
export function getLevelAtPath(
  menu: KandoMenu,
  submenuPathIds: readonly string[],
): MenuLevelView {
  const breadcrumbs: BreadcrumbNode[] = [
    { id: null, name: menu.name, icon: menu.icon },
  ];

  let currentItems: readonly WedgeItem[] = menu.children;
  let parentId: string | null = null;
  let parentName = menu.name;
  let parentIcon = menu.icon;

  for (const id of submenuPathIds) {
    const match = currentItems.find((item) => item.id === id && item.kind === 'submenu');
    if (!match) {
      break;
    }
    breadcrumbs.push({ id: match.id, name: match.name, icon: match.icon });
    parentId = match.id;
    parentName = match.name;
    parentIcon = match.icon;
    currentItems = match.children ?? [];
  }

  return {
    parentId,
    parentName,
    parentIcon,
    items: currentItems,
    breadcrumbs,
    depth: breadcrumbs.length - 1,
  };
}

export function findWedgeById(
  items: readonly WedgeItem[],
  wedgeId: string,
): WedgeItem | null {
  for (const item of items) {
    if (item.id === wedgeId) return item;
    if (item.children && item.children.length > 0) {
      const nested = findWedgeById(item.children, wedgeId);
      if (nested) return nested;
    }
  }
  return null;
}

export function addWedgeToParent(
  menu: KandoMenu,
  parentSubmenuId: string | null,
  wedge: WedgeItem,
): KandoMenu {
  if (parentSubmenuId === null) {
    return {
      ...menu,
      children: [...menu.children, wedge],
    };
  }

  const insertRecursive = (items: readonly WedgeItem[]): readonly WedgeItem[] =>
    items.map((item) => {
      if (item.id === parentSubmenuId && item.kind === 'submenu') {
        return {
          ...item,
          children: [...(item.children ?? []), wedge],
        };
      }
      if (item.children && item.children.length > 0) {
        return {
          ...item,
          children: insertRecursive(item.children),
        };
      }
      return item;
    });

  return {
    ...menu,
    children: insertRecursive(menu.children),
  };
}

export function updateWedgeById(
  menu: KandoMenu,
  wedgeId: string,
  patch: Partial<WedgeItem>,
): KandoMenu {
  const updateRecursive = (items: readonly WedgeItem[]): readonly WedgeItem[] =>
    items.map((item) => {
      if (item.id === wedgeId) {
        const nextKind: ActionKind = patch.kind ?? item.kind;
        const merged: WedgeItem = {
          ...item,
          ...patch,
          id: item.id,
          kind: nextKind,
          ...(nextKind === 'submenu'
            ? { children: patch.children ?? item.children ?? [] }
            : { children: undefined }),
        };
        if (patch.angle === undefined && 'angle' in patch) {
          const { angle: _dropped, ...withoutAngle } = merged;
          return withoutAngle;
        }
        return merged;
      }
      if (item.children && item.children.length > 0) {
        return {
          ...item,
          children: updateRecursive(item.children),
        };
      }
      return item;
    });

  return {
    ...menu,
    children: updateRecursive(menu.children),
  };
}

export function deleteWedgeById(menu: KandoMenu, wedgeId: string): KandoMenu {
  const removeRecursive = (items: readonly WedgeItem[]): readonly WedgeItem[] =>
    items
      .filter((item) => item.id !== wedgeId)
      .map((item) =>
        item.children && item.children.length > 0
          ? { ...item, children: removeRecursive(item.children) }
          : item,
      );

  return {
    ...menu,
    children: removeRecursive(menu.children),
  };
}

export function reorderWedgeById(
  menu: KandoMenu,
  wedgeId: string,
  direction: 'up' | 'down',
): KandoMenu {
  const reorderRecursive = (items: readonly WedgeItem[]): readonly WedgeItem[] => {
    const idx = items.findIndex((item) => item.id === wedgeId);
    if (idx !== -1) {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= items.length) {
        return items;
      }
      const next = [...items];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved!);
      return next;
    }

    return items.map((item) =>
      item.children && item.children.length > 0
        ? { ...item, children: reorderRecursive(item.children) }
        : item,
    );
  };

  return {
    ...menu,
    children: reorderRecursive(menu.children),
  };
}

export interface MenuStats {
  readonly totalWedges: number;
  readonly leafActions: number;
  readonly submenuCount: number;
  readonly maxDepth: number;
}

export function countMenuStats(menu: KandoMenu): MenuStats {
  let totalWedges = 0;
  let leafActions = 0;
  let submenuCount = 0;
  let maxDepth = 1;

  const walk = (items: readonly WedgeItem[], depth: number) => {
    for (const item of items) {
      totalWedges += 1;
      if (depth > maxDepth) maxDepth = depth;
      if (item.kind === 'submenu') {
        submenuCount += 1;
        if (item.children && item.children.length > 0) {
          walk(item.children, depth + 1);
        }
      } else {
        leafActions += 1;
      }
    }
  };

  walk(menu.children, 1);
  return { totalWedges, leafActions, submenuCount, maxDepth };
}

export function cloneMenu(menu: KandoMenu): KandoMenu {
  const cloneWedges = (items: readonly WedgeItem[]): WedgeItem[] =>
    items.map((item) => ({
      ...item,
      id: createKandoId('wedge'),
      ...(item.children ? { children: cloneWedges(item.children) } : {}),
    }));

  return {
    ...menu,
    id: createKandoId('menu'),
    name: `${menu.name} Copy`,
    source: 'custom',
    children: cloneWedges(menu.children),
  };
}

export function isLeafActionKind(kind: ActionKind): kind is LeafActionKind {
  return kind !== 'submenu';
}
