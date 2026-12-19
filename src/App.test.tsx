import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NimiLocalAppTextTurnEvent } from '@nimiplatform/sdk/app';
import { App } from './App';
import { KANDO_STORAGE_KEY } from '@/core/storage';
import type { NimiAppScope, RequireRuntimeFn } from '@/nimi/runtime';

const AI_DESIGNED_MENU_PAYLOAD = JSON.stringify({
  name: 'Rust & TS Forge',
  icon: '🦀',
  shortcut: 'Ctrl+Alt+R',
  description: 'AI-crafted radial pie menu for full-stack Rust and TypeScript.',
  accentColor: '#f97316',
  tags: ['rust', 'typescript'],
  rationale: 'Puts Cargo tasks in one nested submenu and editor actions on cardinal wedges.',
  wedges: [
    {
      name: 'Cargo Suite',
      icon: '📦',
      kind: 'submenu',
      accentColor: '#f97316',
      children: [
        { name: 'Cargo Check', icon: '✅', kind: 'command', command: 'cargo check' },
        { name: 'Cargo Test', icon: '🧪', kind: 'command', command: 'cargo test' },
        { name: 'Clippy Lint', icon: '🧹', kind: 'command', command: 'cargo clippy' },
      ],
    },
    { name: 'Command Palette', icon: '🔍', kind: 'hotkey', shortcut: 'Ctrl+Shift+P' },
    { name: 'Format & Save', icon: '✨', kind: 'macro', macro: 'Alt+Shift+F -> Ctrl+S' },
    { name: 'Vitest Suite', icon: '⚡', kind: 'command', command: 'pnpm test' },
    { name: 'Git Status', icon: '🌿', kind: 'command', command: 'git status -sb' },
    { name: 'Docs.rs', icon: '🔗', kind: 'uri', uri: 'https://docs.rs/' },
  ],
});

function createMockRuntimeFn(): RequireRuntimeFn {
  return vi.fn(async () => {
    const events: NimiLocalAppTextTurnEvent[] = [
      { type: 'delta', sequence: '1', traceId: 'tr-1', itemIndex: 0, text: AI_DESIGNED_MENU_PAYLOAD },
      { type: 'completed', sequence: '2', traceId: 'tr-1', finishReason: 'stop' },
    ];
    const mockScope = {
      signal: new AbortController().signal,
      viewKey: 'vk-test',
      features: {},
      client: {
        ai: {
          text: {
            streamTurn: async () => ({
              cancel: async () => undefined,
              async *[Symbol.asyncIterator]() {
                for (const ev of events) yield ev;
              },
            }),
          },
        },
      },
    } as unknown as NimiAppScope;
    return { ok: true as const, scope: mockScope };
  });
}

describe('Kando App end-to-end interactions', () => {
  beforeEach(() => {
    window.localStorage.removeItem(KANDO_STORAGE_KEY);
    document.body.innerHTML = '';
  });

  it('boots cleanly offline with 4 preloaded menus, live SVG wheel, and zero permanent model pills', () => {
    render(<App />);

    expect(screen.getByTestId('kd-menu-count')).toHaveTextContent('4 Menus');
    expect(screen.getByTestId('kd-nav-stage')).toBeInTheDocument();
    expect(screen.getByTestId('kd-nav-editor')).toBeInTheDocument();
    expect(screen.getByTestId('kd-radial-svg')).toBeInTheDocument();
    expect(screen.getByTestId('kd-open-ai-btn')).toBeInTheDocument();

    // Non-intrusive: AI drawer and <nimi-model-pill> are NOT rendered until requested.
    expect(screen.queryByTestId('kd-ai-drawer')).not.toBeInTheDocument();
    expect(document.querySelector('nimi-model-pill')).toBeNull();
  });

  it('triggers leaf wedge actions, navigates nested submenus, and steps back via center hub', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Click top leaf wedge (Terminal)
    const terminalWedge = screen.getByRole('button', { name: /Terminal \(command\)/i });
    await user.click(terminalWedge);

    expect(screen.getByTestId('kd-action-toast')).toHaveTextContent('wt -d .');

    // Click submenu wedge (Git Suite)
    const gitSuiteWedge = screen.getByRole('button', { name: /Git Suite \(submenu\)/i });
    await user.click(gitSuiteWedge);

    // Submenu children appear on the radial wheel
    expect(
      screen.getByRole('button', { name: /Git Status \(command\)/i }),
    ).toBeInTheDocument();

    // Click center hub to navigate back to root ring
    await user.click(screen.getByTestId('kd-radial-center'));
    expect(
      screen.getByRole('button', { name: /Command Palette \(hotkey\)/i }),
    ).toBeInTheDocument();
  });

  it('supports press-drag-release marking-menu gesture strokes on the radial wheel', () => {
    render(<App />);
    const svg = screen.getByTestId('kd-radial-svg');
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 460,
      height: 460,
      right: 460,
      bottom: 460,
      toJSON: () => ({}),
    });

    // Press at center (230, 230), drag straight up (0° -> Terminal), and release
    fireEvent.pointerDown(svg, { button: 0, clientX: 230, clientY: 230, pointerId: 1 });
    fireEvent.pointerMove(svg, { button: 0, clientX: 230, clientY: 110, pointerId: 1 });
    expect(screen.getByTestId('kd-gesture-trail')).toBeInTheDocument();

    fireEvent.pointerUp(svg, { button: 0, clientX: 230, clientY: 110, pointerId: 1 });
    expect(screen.getByTestId('kd-action-toast')).toHaveTextContent('Terminal');
    expect(screen.getByTestId('kd-action-toast')).toHaveTextContent(/Gesture/i);
  });

  it('edits menus and adds wedges in Menu Editor and retains state across transient disconnect', async () => {
    const user = userEvent.setup();
    const shell = document.createElement('nimi-shell');
    document.body.appendChild(shell);

    render(<App />);

    await user.click(screen.getByTestId('kd-nav-editor'));
    await user.click(screen.getByTestId('kd-add-wedge-btn'));

    // Simulate transient Nimi disconnect — local edits must remain completely intact
    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, viewKey: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(screen.getByTestId('kd-menu-count')).toHaveTextContent('4 Menus');
    expect(screen.getByDisplayValue('New Hotkey')).toBeInTheDocument();
  });

  it('opens AI Designer drawer, validates empty prompt, generates a radial menu, and saves to library', async () => {
    const user = userEvent.setup();
    const requireRuntimeFn = createMockRuntimeFn();
    render(<App requireRuntimeFn={requireRuntimeFn} />);

    // Open AI drawer
    await user.click(screen.getByTestId('kd-open-ai-btn'));
    const drawer = screen.getByTestId('kd-ai-drawer');
    expect(drawer).toBeInTheDocument();

    // `<nimi-model-pill slot-id="menu_designer">` lives strictly inside the drawer
    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('menu_designer');

    // Empty prompt triggers error banner
    await user.click(screen.getByTestId('kd-ai-generate-btn'));
    expect(screen.getByTestId('kd-ai-error')).toBeInTheDocument();

    // Load sample prompt and generate
    await user.click(screen.getByTestId('kd-ai-sample-btn'));
    expect((screen.getByTestId('kd-ai-input') as HTMLTextAreaElement).value.length).toBeGreaterThan(20);

    await user.click(screen.getByTestId('kd-ai-generate-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('kd-ai-save-btn')).toBeInTheDocument();
    });

    // Save AI menu to library -> menu count increments to 5 and switches live wheel to it!
    await user.click(screen.getByTestId('kd-ai-save-btn'));

    expect(screen.getByTestId('kd-menu-count')).toHaveTextContent('5 Menus');
    expect(screen.getByTestId('kd-radial-svg')).toHaveAttribute(
      'aria-label',
      'Kando radial pie menu: Rust & TS Forge',
    );
  });
});
