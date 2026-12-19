import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { BUILTIN_KANDO_MENUS } from '@/core/presets';
import {
  attachKandoMenusProvider,
  dispatchKandoMenusOperation,
  KANDO_MENUS_INTEGRATION_ID,
  KANDO_MENUS_OPERATIONS,
  MENUS_EXPORT_JSON_OP,
  MENUS_LIST_OP,
  resolveKandoIntegrationProvider,
  serveKandoMenusScope,
  type MenusExportJsonOutput,
  type MenusListOutput,
} from './menus-provider';
import type { NimiAppScope, NimiShellElement } from './runtime';

describe('Kando menus integration provider (io.github.nimiplatform.kando.menus.v1)', () => {
  const store = { readMenus: () => BUILTIN_KANDO_MENUS };

  it('declares read-only operations with retryPolicy none and supportsCancel false', () => {
    expect(KANDO_MENUS_OPERATIONS.map((op) => op.name)).toEqual([
      MENUS_LIST_OP,
      MENUS_EXPORT_JSON_OP,
    ]);
    for (const op of KANDO_MENUS_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
  });

  it('dispatches menus.list with query, tag, and limit filters', () => {
    const all = dispatchKandoMenusOperation(store, MENUS_LIST_OP, '{}') as MenusListOutput;
    expect(all.totalMenus).toBe(4);
    expect(all.matchedCount).toBe(4);

    const byTag = dispatchKandoMenusOperation(
      store,
      MENUS_LIST_OP,
      JSON.stringify({ tag: 'creative' }),
    ) as MenusListOutput;
    expect(byTag.matchedCount).toBe(1);
    expect(byTag.menus[0]?.name).toBe('Creative Studio');

    const limited = dispatchKandoMenusOperation(
      store,
      MENUS_LIST_OP,
      JSON.stringify({ limit: 2 }),
    ) as MenusListOutput;
    expect(limited.menus).toHaveLength(2);
  });

  it('dispatches menus.export_json for full library and single menus', () => {
    const full = dispatchKandoMenusOperation(
      store,
      MENUS_EXPORT_JSON_OP,
      '{}',
    ) as MenusExportJsonOutput;
    expect(full.format).toBe('kando-menus-v2');
    expect(full.menuCount).toBe(4);
    expect(JSON.parse(full.json).menus).toHaveLength(4);

    const single = dispatchKandoMenusOperation(
      store,
      MENUS_EXPORT_JSON_OP,
      JSON.stringify({ menuId: 'menu-dev-flow' }),
    ) as MenusExportJsonOutput;
    expect(single.format).toBe('kando-single-menu-v2');
    expect(single.menuCount).toBe(1);
    expect(JSON.parse(single.json).menu.root.name).toBe('Developer Flow');

    expect(() =>
      dispatchKandoMenusOperation(
        store,
        MENUS_EXPORT_JSON_OP,
        JSON.stringify({ menuId: 'missing-id' }),
      ),
    ).toThrow('KANDO_MENU_NOT_FOUND');

    expect(() => dispatchKandoMenusOperation(store, MENUS_LIST_OP, '{bad')).toThrow(
      'KANDO_INVALID_INPUT',
    );
    expect(() => dispatchKandoMenusOperation(store, 'menus.unknown', '{}')).toThrow(
      'KANDO_UNSUPPORTED_OPERATION',
    );
  });

  it('serves provider calls and unregisters cleanly when aborted', async () => {
    const controller = new AbortController();
    const registerProvider = vi.fn(async () => ({ targetRef: 'target-kando-1' }));
    const unregisterProvider = vi.fn(async () => undefined);
    const completeProvider = vi.fn(async () => undefined);
    let polled = false;
    const pollProvider = vi.fn(async () => {
      if (!polled) {
        polled = true;
        return {
          calls: [
            {
              callId: 'call-1',
              targetRef: 'target-kando-1',
              operation: MENUS_LIST_OP,
              inputJson: JSON.stringify({ query: 'Developer' }),
            },
          ],
        };
      }
      controller.abort();
      return { calls: [] };
    });

    const provider = {
      registerProvider,
      unregisterProvider,
      pollProvider,
      completeProvider,
    } as unknown as NimiAppIntegrationProvider;

    await serveKandoMenusScope(provider, store, controller.signal);

    expect(registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({ integrationId: KANDO_MENUS_INTEGRATION_ID }),
    );
    expect(completeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        callId: 'call-1',
        errorCode: '',
      }),
    );
    expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-kando-1' });
  });

  it('resolves direct scope.client.integration and attaches passively to shell', async () => {
    const registerProvider = vi.fn(async () => ({ targetRef: 'ref-shell' }));
    const unregisterProvider = vi.fn(async () => undefined);
    const pollProvider = vi.fn(
      () => new Promise<{ calls: [] }>(() => undefined),
    );
    const completeProvider = vi.fn(async () => undefined);

    const mockScope = {
      signal: new AbortController().signal,
      viewKey: 'vk-1',
      features: {},
      client: {
        integration: {
          registerProvider,
          unregisterProvider,
          pollProvider,
          completeProvider,
        },
      },
    } as unknown as NimiAppScope;

    expect(resolveKandoIntegrationProvider(mockScope)).not.toBeNull();

    const shellEl = document.createElement('div') as unknown as NimiShellElement;
    Object.defineProperty(shellEl, 'scope', { value: mockScope, configurable: true });

    const detach = attachKandoMenusProvider({ shell: shellEl, store });
    await Promise.resolve();
    expect(registerProvider).toHaveBeenCalledTimes(1);
    detach();
  });
});
