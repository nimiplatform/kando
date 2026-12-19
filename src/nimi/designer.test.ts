import { describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import {
  DESIGNER_MAX_TOKENS,
  MENU_DESIGNER_SLOT_ID,
  parseAiDesignedMenu,
  runMenuDesignerWithAi,
  SAMPLE_DESIGNER_PROMPT,
} from './designer';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  type NimiAppScope,
  type RequireRuntimeFn,
} from './runtime';

const VALID_AI_MENU_JSON = JSON.stringify({
  name: 'Rust & TS Forge',
  icon: '🦀',
  shortcut: 'Ctrl+Alt+R',
  description: 'Fast radial ring for Rust Cargo and TypeScript workflows.',
  accentColor: '#f97316',
  tags: ['rust', 'typescript'],
  rationale: 'Groups Cargo tasks in a submenu while keeping hotkeys on top wedges.',
  wedges: [
    {
      name: 'Cargo Suite',
      icon: '📦',
      kind: 'submenu',
      accentColor: '#f97316',
      children: [
        { name: 'Cargo Check', icon: '✅', kind: 'command', command: 'cargo check' },
        { name: 'Cargo Test', icon: '🧪', kind: 'command', command: 'cargo test' },
        { name: 'Clippy', icon: '🧹', kind: 'command', command: 'cargo clippy' },
      ],
    },
    { name: 'Command Palette', icon: '🔍', kind: 'hotkey', shortcut: 'Ctrl+Shift+P' },
    { name: 'Format & Save', icon: '✨', kind: 'macro', macro: 'Alt+Shift+F -> Ctrl+S' },
    { name: 'Vitest Suite', icon: '⚡', kind: 'command', command: 'pnpm test' },
    { name: 'Git Status', icon: '🌿', kind: 'command', command: 'git status -sb' },
    { name: 'Docs.rs', icon: '🔗', kind: 'uri', uri: 'https://docs.rs/' },
  ],
});

function createMockStream(events: readonly NimiLocalAppTextTurnEvent[]) {
  return {
    cancel: vi.fn(async () => undefined),
    async *[Symbol.asyncIterator]() {
      for (const ev of events) {
        yield ev;
      }
    },
  };
}

describe('AI Workflow Menu Designer (menu_designer slot)', () => {
  it('parses structured JSON and fenced markdown responses with nested submenus', () => {
    const fenced = `Here is your radial menu:\n\`\`\`json\n${VALID_AI_MENU_JSON}\n\`\`\``;
    const parsed = parseAiDesignedMenu(fenced);
    expect(parsed.menu.name).toBe('Rust & TS Forge');
    expect(parsed.menu.source).toBe('ai');
    expect(parsed.menu.children).toHaveLength(6);
    expect(parsed.menu.children[0]?.kind).toBe('submenu');
    expect(parsed.menu.children[0]?.children).toHaveLength(3);
    expect(parsed.rationale).toContain('Cargo tasks');
  });

  it('throws clear errors on invalid or insufficient JSON instead of faking menus', () => {
    expect(() => parseAiDesignedMenu('plain text without json')).toThrow(
      'AI_DESIGNER_INVALID_JSON',
    );
    expect(() => parseAiDesignedMenu('{"name":"Broken"}')).toThrow(
      'AI_DESIGNER_MISSING_WEDGES',
    );
    expect(() =>
      parseAiDesignedMenu('{"name":"Too Small","wedges":[{"name":"One","kind":"hotkey"}]}'),
    ).toThrow('AI_DESIGNER_INSUFFICIENT_WEDGES');
  });

  it('gates on requireNimiRuntime with slotId menu_designer and handles blocked state', async () => {
    const requireRuntimeFn: RequireRuntimeFn = vi.fn(async () => ({
      ok: false as const,
      reason: 'disconnected' as const,
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
      slotId: MENU_DESIGNER_SLOT_ID,
    }));

    const outcome = await runMenuDesignerWithAi({
      context: { prompt: SAMPLE_DESIGNER_PROMPT },
      requireRuntimeFn,
    });

    expect(requireRuntimeFn).toHaveBeenCalledWith({
      feature: 'AI Workflow Menu Designer',
      slotId: 'menu_designer',
    });
    expect(outcome.status).toBe('connection-required');
  });

  it('streams text generation with maxTokens 2048 and parses completed radial menu', async () => {
    const streamTurn = vi.fn(async () =>
      createMockStream([
        { type: 'delta', sequence: '1', traceId: 't1', itemIndex: 0, text: VALID_AI_MENU_JSON.slice(0, 120) },
        { type: 'delta', sequence: '2', traceId: 't1', itemIndex: 0, text: VALID_AI_MENU_JSON.slice(120) },
        { type: 'completed', sequence: '3', traceId: 't1', finishReason: 'stop' },
      ]),
    );

    const mockScope = {
      signal: new AbortController().signal,
      viewKey: 'v1',
      features: {},
      client: {
        ai: {
          text: { streamTurn },
        },
      },
    } as unknown as NimiAppScope;

    const deltas: string[] = [];
    const outcome = await runMenuDesignerWithAi({
      context: { prompt: SAMPLE_DESIGNER_PROMPT, existingMenuNames: ['Developer Flow'] },
      onDelta: (delta) => deltas.push(delta),
      requireRuntimeFn: async () => ({ ok: true, scope: mockScope }),
    });

    expect(streamTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        selection: { slotId: 'menu_designer' },
        maxTokens: DESIGNER_MAX_TOKENS,
      }),
    );
    expect(deltas).toHaveLength(2);
    expect(outcome.status).toBe('completed');
    if (outcome.status === 'completed') {
      expect(outcome.result.menu.name).toBe('Rust & TS Forge');
      expect(outcome.result.menu.children).toHaveLength(6);
    }
  });

  it('returns failed status cleanly when model fails or returns empty text', async () => {
    const streamTurn = vi.fn(async () =>
      createMockStream([
        {
          type: 'failed',
          sequence: '1',
          traceId: 't2',
          reasonCode: 'AI_MODEL_TIMEOUT',
          actionHint: 'Retry shortly',
        },
      ]),
    );

    const mockScope = {
      signal: new AbortController().signal,
      viewKey: 'v1',
      features: {},
      client: { ai: { text: { streamTurn } } },
    } as unknown as NimiAppScope;

    const outcome = await runMenuDesignerWithAi({
      context: { prompt: 'Design a music mastering menu' },
      requireRuntimeFn: async () => ({ ok: true, scope: mockScope }),
    });

    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.message).toContain('AI_MODEL_TIMEOUT');
    }
  });
});
