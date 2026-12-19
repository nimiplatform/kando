import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { createKandoId } from '@/core/menu-tree';
import { ACCENT_SWATCHES } from '@/core/presets';
import type { ActionKind, KandoMenu, WedgeItem } from '@/core/types';
import {
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const MENU_DESIGNER_SLOT_ID = 'menu_designer';
export const DESIGNER_MAX_TOKENS = 2048;

export const SAMPLE_DESIGNER_PROMPT =
  'Design a fast radial pie menu for a Rust & TypeScript full-stack workflow with 6 wedges including a Cargo & Tests submenu, Git quick commands, editor hotkeys, a format-and-save macro, and a docs URI.';

export interface MenuDesignerContext {
  readonly prompt: string;
  readonly existingMenuNames?: readonly string[];
}

export interface AiDesignedMenuResult {
  readonly menu: KandoMenu;
  readonly rationale: string;
  readonly rawText: string;
}

export type MenuDesignerOutcome =
  | { readonly status: 'completed'; readonly result: AiDesignedMenuResult }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | {
      readonly status: 'connection-required';
      readonly blocked: NimiRequireRuntimeBlockedResult;
    }
  | {
      readonly status: 'failed';
      readonly message: string;
      readonly partialText: string;
    };

export function buildMenuDesignerMessages(
  context: MenuDesignerContext,
): readonly NimiLocalAppTextMessage[] {
  const existing = (context.existingMenuNames ?? []).slice(0, 10).join(', ');

  const systemText = [
    'You are the Kando AI Workflow Menu Designer.',
    'Design a practical, ergonomic radial pie menu tailored to the user workflow.',
    'Produce 5 to 8 top-level wedges, and include at least 1 nested "submenu" wedge containing 3 to 5 focused child actions.',
    'Valid wedge "kind" values: "command", "hotkey", "uri", "macro", "submenu".',
    'Use crisp single emoji icons and valid hex accent colors.',
    'Return ONLY a single valid JSON object matching this exact schema (no commentary outside JSON):',
    '{',
    '  "name": "Rust & TS Forge",',
    '  "icon": "🦀",',
    '  "shortcut": "Ctrl+Alt+R",',
    '  "description": "Fast radial command ring for Rust cargo builds, TypeScript checks, and Git operations.",',
    '  "accentColor": "#f97316",',
    '  "tags": ["rust", "typescript", "dev"],',
    '  "rationale": "Places high-frequency terminal and formatting actions at cardinal directions while grouping Cargo sub-tasks into one clean submenu.",',
    '  "wedges": [',
    '    { "name": "Cargo Suite", "icon": "📦", "kind": "submenu", "accentColor": "#f97316", "children": [',
    '      { "name": "Cargo Check", "icon": "✅", "kind": "command", "command": "cargo check --workspace" },',
    '      { "name": "Cargo Test", "icon": "🧪", "kind": "command", "command": "cargo test" },',
    '      { "name": "Clippy Lint", "icon": "🧹", "kind": "command", "command": "cargo clippy -- -D warnings" }',
    '    ] },',
    '    { "name": "Command Palette", "icon": "🔍", "kind": "hotkey", "shortcut": "Ctrl+Shift+P", "accentColor": "#a855f7" },',
    '    { "name": "Format & Save", "icon": "✨", "kind": "macro", "macro": "Alt+Shift+F -> Ctrl+S", "accentColor": "#ec4899" },',
    '    { "name": "Vitest Watch", "icon": "⚡", "kind": "command", "command": "pnpm test", "accentColor": "#10b981" },',
    '    { "name": "Docs.rs", "icon": "🔗", "kind": "uri", "uri": "https://docs.rs/", "accentColor": "#38bdf8" }',
    '  ]',
    '}',
  ].join('\n');

  const userText = [
    `Workflow Request: ${context.prompt.trim()}`,
    existing ? `Existing menus in user library (pick a distinct name): ${existing}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', text: systemText },
    { role: 'user', text: userText },
  ];
}

function extractBalancedJsonObject(raw: string): string | null {
  const fenceMatch = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/iu.exec(raw);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1];
  }

  const start = raw.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }

  return null;
}

function normalizeKind(raw: unknown, hasChildren: boolean): ActionKind {
  if (hasChildren) return 'submenu';
  if (typeof raw !== 'string') return 'hotkey';
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'submenu' || lowered === 'folder' || lowered === 'group') return 'submenu';
  if (lowered === 'command' || lowered === 'cmd' || lowered === 'shell' || lowered === 'execute-command') {
    return 'command';
  }
  if (lowered === 'uri' || lowered === 'url' || lowered === 'link' || lowered === 'open-uri') {
    return 'uri';
  }
  if (lowered === 'macro' || lowered === 'sequence' || lowered === 'execute-macro') {
    return 'macro';
  }
  return 'hotkey';
}

function sanitizeColor(raw: unknown, fallbackIndex: number): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{3,8}$/u.test(raw.trim())) {
    return raw.trim();
  }
  return ACCENT_SWATCHES[fallbackIndex % ACCENT_SWATCHES.length]!;
}

function parseAiWedge(raw: unknown, idx: number, depth = 0): WedgeItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || depth > 3) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  const name =
    typeof rec.name === 'string' && rec.name.trim()
      ? rec.name.trim().slice(0, 42)
      : typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim().slice(0, 42)
        : '';
  if (!name) return null;

  const rawChildren = Array.isArray(rec.children)
    ? rec.children
    : Array.isArray(rec.items)
      ? rec.items
      : null;

  const parsedChildren = rawChildren
    ? rawChildren
        .map((child, childIdx) => parseAiWedge(child, childIdx, depth + 1))
        .filter((child): child is WedgeItem => child !== null)
        .slice(0, 8)
    : [];

  const kind = normalizeKind(rec.kind ?? rec.type, parsedChildren.length > 0);
  const accentColor = sanitizeColor(rec.accentColor ?? rec.color, idx);
  const icon =
    typeof rec.icon === 'string' && rec.icon.trim()
      ? rec.icon.trim().slice(0, 6)
      : kind === 'submenu'
        ? '📂'
        : kind === 'command'
          ? '💻'
          : kind === 'uri'
            ? '🔗'
            : kind === 'macro'
              ? '✨'
              : '⌨️';

  const quickSelectKey =
    typeof rec.quickSelectKey === 'string' && rec.quickSelectKey.trim()
      ? rec.quickSelectKey.trim().slice(0, 1)
      : idx < 9
        ? String(idx + 1)
        : undefined;

  const angle =
    typeof rec.angle === 'number' && Number.isFinite(rec.angle)
      ? ((Math.round(rec.angle) % 360) + 360) % 360
      : undefined;

  if (kind === 'submenu') {
    return {
      id: createKandoId('wedge'),
      name,
      icon,
      kind: 'submenu',
      accentColor,
      ...(angle !== undefined ? { angle } : {}),
      ...(quickSelectKey ? { quickSelectKey } : {}),
      children: parsedChildren,
    };
  }

  const genericPayload =
    typeof rec.payload === 'string' && rec.payload.trim() ? rec.payload.trim() : undefined;

  return {
    id: createKandoId('wedge'),
    name,
    icon,
    kind,
    accentColor,
    ...(angle !== undefined ? { angle } : {}),
    ...(quickSelectKey ? { quickSelectKey } : {}),
    ...(kind === 'command'
      ? {
          command:
            (typeof rec.command === 'string' && rec.command.trim()) ||
            genericPayload ||
            `echo "${name}"`,
        }
      : {}),
    ...(kind === 'hotkey'
      ? {
          shortcut:
            (typeof rec.shortcut === 'string' && rec.shortcut.trim()) ||
            (typeof rec.hotkey === 'string' && rec.hotkey.trim()) ||
            genericPayload ||
            'Ctrl+Shift+K',
        }
      : {}),
    ...(kind === 'uri'
      ? {
          uri:
            (typeof rec.uri === 'string' && rec.uri.trim()) ||
            (typeof rec.url === 'string' && rec.url.trim()) ||
            genericPayload ||
            'https://kando.menu/',
        }
      : {}),
    ...(kind === 'macro'
      ? {
          macro:
            (typeof rec.macro === 'string' && rec.macro.trim()) ||
            genericPayload ||
            'Ctrl+C -> Tab -> Ctrl+V',
        }
      : {}),
  };
}

/**
 * Extracts and validates the structured AI Workflow Menu Designer JSON response.
 * Throws descriptive error codes if the model returned non-JSON or insufficient wedges;
 * never synthesizes fake menus on failure.
 */
export function parseAiDesignedMenu(rawText: string): AiDesignedMenuResult {
  const trimmed = rawText.trim();
  const jsonBlock = extractBalancedJsonObject(trimmed);
  if (!jsonBlock) {
    throw new Error('AI_DESIGNER_INVALID_JSON');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonBlock);
  } catch {
    throw new Error('AI_DESIGNER_INVALID_JSON');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI_DESIGNER_INVALID_JSON');
  }

  const rec = parsed as Record<string, unknown>;
  const menuObj =
    rec.menu && typeof rec.menu === 'object' && !Array.isArray(rec.menu)
      ? (rec.menu as Record<string, unknown>)
      : rec;

  const rawWedges = Array.isArray(menuObj.wedges)
    ? menuObj.wedges
    : Array.isArray(menuObj.children)
      ? menuObj.children
      : Array.isArray(menuObj.items)
        ? menuObj.items
        : null;

  if (!rawWedges) {
    throw new Error('AI_DESIGNER_MISSING_WEDGES');
  }

  const wedges = rawWedges
    .map((item, idx) => parseAiWedge(item, idx, 0))
    .filter((item): item is WedgeItem => item !== null)
    .slice(0, 8);

  if (wedges.length < 3) {
    throw new Error('AI_DESIGNER_INSUFFICIENT_WEDGES');
  }

  const name =
    typeof menuObj.name === 'string' && menuObj.name.trim()
      ? menuObj.name.trim().slice(0, 56)
      : 'AI Workflow Ring';

  const icon =
    typeof menuObj.icon === 'string' && menuObj.icon.trim()
      ? menuObj.icon.trim().slice(0, 6)
      : '✨';

  const shortcut =
    typeof menuObj.shortcut === 'string' && menuObj.shortcut.trim()
      ? menuObj.shortcut.trim().slice(0, 36)
      : 'Ctrl+Alt+A';

  const description =
    typeof menuObj.description === 'string' && menuObj.description.trim()
      ? menuObj.description.trim().slice(0, 260)
      : `AI-designed Kando radial workflow menu with ${wedges.length} wedges.`;

  const accentColor = sanitizeColor(menuObj.accentColor, 0);

  const rawTags = Array.isArray(menuObj.tags)
    ? menuObj.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];
  const tags =
    rawTags.length > 0
      ? [...new Set(['ai-designed', ...rawTags.map((t) => t.trim().slice(0, 24))])].slice(0, 6)
      : ['ai-designed', 'workflow'];

  const rationale =
    typeof rec.rationale === 'string' && rec.rationale.trim()
      ? rec.rationale.trim().slice(0, 420)
      : `Structured ${wedges.length} radial wedges for rapid directional marking gestures.`;

  const menu: KandoMenu = {
    id: createKandoId('menu-ai'),
    name,
    icon,
    shortcut,
    description,
    tags,
    accentColor,
    centered: true,
    hoverMode: false,
    source: 'ai',
    children: wedges,
  };

  return {
    menu,
    rationale,
    rawText: trimmed,
  };
}

/**
 * Invokes the optional on-demand `menu_designer` text.generate slot via Nimi Runtime
 * gated with `requireNimiRuntime({ feature: 'AI Workflow Menu Designer', slotId: 'menu_designer' })`.
 */
export async function runMenuDesignerWithAi(options: {
  readonly context: MenuDesignerContext;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<MenuDesignerOutcome> {
  if (!options.context.prompt.trim()) {
    return {
      status: 'failed',
      message: 'Describe the workflow you want or click "Load Sample Prompt" first.',
      partialText: '',
    };
  }

  const messages = buildMenuDesignerMessages(options.context);
  const requireFn = options.requireRuntimeFn ?? requireNimiRuntime;
  const runtime = await requireFn({
    feature: 'AI Workflow Menu Designer',
    slotId: MENU_DESIGNER_SLOT_ID,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required', blocked: runtime };
  }

  const { scope } = runtime;
  if (scope.signal.aborted || options.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  options.signal?.addEventListener('abort', triggerCancel, { once: true });
  scope.signal.addEventListener('abort', triggerCancel, { once: true });

  let accumulated = '';
  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: MENU_DESIGNER_SLOT_ID },
      messages: [...messages],
      maxTokens: DESIGNER_MAX_TOKENS,
      temperature: 0.5,
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => stream.cancel();

    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || options.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        options.onDelta?.(event.text, accumulated);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Workflow Menu Designer failed'}${hint}`,
          partialText: accumulated,
        };
      } else if (event.type === 'completed') {
        const clean = accumulated.trim();
        if (!clean) {
          return {
            status: 'failed',
            message: 'Model returned an empty menu draft. Please try again.',
            partialText: '',
          };
        }
        try {
          return {
            status: 'completed',
            result: parseAiDesignedMenu(clean),
          };
        } catch (parseErr) {
          return {
            status: 'failed',
            message:
              parseErr instanceof Error
                ? `Could not parse AI-designed radial menu JSON (${parseErr.message}).`
                : 'Could not parse AI-designed radial menu JSON.',
            partialText: clean,
          };
        }
      }
    }

    if (cancelled) {
      return { status: 'cancelled', partialText: accumulated };
    }

    const finalClean = accumulated.trim();
    if (!finalClean) {
      return {
        status: 'failed',
        message: 'Model finished without returning a radial menu.',
        partialText: '',
      };
    }

    try {
      return {
        status: 'completed',
        result: parseAiDesignedMenu(finalClean),
      };
    } catch (parseErr) {
      return {
        status: 'failed',
        message:
          parseErr instanceof Error
            ? `Could not parse AI-designed radial menu JSON (${parseErr.message}).`
            : 'Could not parse AI-designed radial menu JSON.',
        partialText: finalClean,
      };
    }
  } catch (error) {
    if (cancelled || scope.signal.aborted || options.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', triggerCancel);
    scope.signal.removeEventListener('abort', triggerCancel);
  }
}
