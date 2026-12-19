export type ActionKind = 'command' | 'hotkey' | 'uri' | 'macro' | 'submenu';

export type LeafActionKind = Exclude<ActionKind, 'submenu'>;

export interface WedgeItem {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly kind: ActionKind;
  /** Optional fixed angle in degrees (0 = top, 90 = right, 180 = bottom, 270 = left). */
  readonly angle?: number;
  /** Optional custom wedge accent hex color. */
  readonly accentColor?: string;
  /** Single-key quick-select shortcut (e.g. "1", "g", "t"). */
  readonly quickSelectKey?: string;
  /** Payload for `command` items (e.g. "git status --short"). */
  readonly command?: string;
  /** Payload for `hotkey` items (e.g. "Ctrl+Shift+P"). */
  readonly shortcut?: string;
  /** Payload for `uri` items (e.g. "https://kando.menu"). */
  readonly uri?: string;
  /** Payload for `macro` items (e.g. "Alt+Shift+F -> Ctrl+S"). */
  readonly macro?: string;
  /** Child wedges for `submenu` items. */
  readonly children?: readonly WedgeItem[];
}

export interface KandoMenu {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly shortcut: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly accentColor: string;
  readonly centered: boolean;
  readonly hoverMode: boolean;
  readonly source: 'builtin' | 'custom' | 'imported' | 'ai';
  readonly children: readonly WedgeItem[];
}

export type KandoThemeId =
  | 'sakura-neon'
  | 'midnight-glass'
  | 'warm-parchment'
  | 'minimal-mono';

export interface KandoThemeConfig {
  readonly id: KandoThemeId;
  readonly label: string;
  readonly subtitle: string;
  readonly polarity: 'dark' | 'light';
  readonly stageBackground: string;
  readonly stageGridStroke: string;
  readonly ringTrackFill: string;
  readonly ringTrackStroke: string;
  readonly wedgeFill: string;
  readonly wedgeHoverFill: string;
  readonly wedgeStroke: string;
  readonly backWedgeFill: string;
  readonly centerFillStart: string;
  readonly centerFillEnd: string;
  readonly centerStroke: string;
  readonly centerTextColor: string;
  readonly labelColor: string;
  readonly subLabelColor: string;
  readonly trailColor: string;
  readonly trailGlow: string;
  readonly defaultAccent: string;
  readonly swatchColors: readonly string[];
}

export type TriggerMethod = 'click' | 'gesture' | 'keyboard';

export interface GestureLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly menuId: string;
  readonly menuName: string;
  readonly path: readonly string[];
  readonly itemId: string;
  readonly itemName: string;
  readonly icon: string;
  readonly kind: LeafActionKind;
  readonly payload: string;
  readonly triggerMethod: TriggerMethod;
  readonly angleDeg?: number;
}

export interface PersistedKandoState {
  readonly version: 2;
  readonly menus: readonly KandoMenu[];
  readonly activeMenuId: string;
  readonly themeId: KandoThemeId;
  readonly gestureLog: readonly GestureLogEntry[];
}

export interface WedgeSector {
  readonly index: number;
  readonly center: number;
  readonly start: number;
  readonly end: number;
}

export interface RadialHitResult {
  readonly zone: 'center' | 'wedge' | 'back' | 'none';
  readonly index: number;
  readonly distance: number;
  readonly angleDeg: number;
  readonly withinRing: boolean;
}
