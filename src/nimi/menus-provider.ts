import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import {
  exportKandoMenusJson,
  exportSingleMenuJson,
  KANDO_SCHEMA_VERSION,
} from '@/core/kando-json';
import { countMenuStats } from '@/core/menu-tree';
import { loadPersistedState } from '@/core/storage';
import type { KandoMenu } from '@/core/types';

export const KANDO_MENUS_INTEGRATION_ID = 'io.github.nimiplatform.kando.menus.v1';
export const KANDO_MENUS_DISPLAY_NAME = 'Kando · Radial Pie-Menu Library Provider';
export const MENUS_LIST_OP = 'menus.list';
export const MENUS_EXPORT_JSON_OP = 'menus.export_json';

export interface KandoMenuSummary {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly shortcut: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly source: KandoMenu['source'];
  readonly topLevelWedges: number;
  readonly totalWedges: number;
  readonly submenuCount: number;
}

export interface MenusListOutput {
  readonly totalMenus: number;
  readonly matchedCount: number;
  readonly menus: readonly KandoMenuSummary[];
}

export interface MenusExportJsonOutput {
  readonly version: string;
  readonly format: 'kando-menus-v2' | 'kando-single-menu-v2';
  readonly menuCount: number;
  readonly menuId: string | null;
  readonly json: string;
}

const MENUS_LIST_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string' },
    tag: { type: 'string' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const MENU_SUMMARY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    icon: { type: 'string' },
    shortcut: { type: 'string' },
    description: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    source: { type: 'string' },
    topLevelWedges: { type: 'integer' },
    totalWedges: { type: 'integer' },
    submenuCount: { type: 'integer' },
  },
  required: [
    'id',
    'name',
    'icon',
    'shortcut',
    'description',
    'tags',
    'source',
    'topLevelWedges',
    'totalWedges',
    'submenuCount',
  ],
};

const MENUS_LIST_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalMenus: { type: 'integer' },
    matchedCount: { type: 'integer' },
    menus: { type: 'array', items: MENU_SUMMARY_SCHEMA },
  },
  required: ['totalMenus', 'matchedCount', 'menus'],
});

const MENUS_EXPORT_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    menuId: { type: 'string' },
    menuName: { type: 'string' },
  },
});

const MENUS_EXPORT_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    version: { type: 'string' },
    format: { type: 'string', enum: ['kando-menus-v2', 'kando-single-menu-v2'] },
    menuCount: { type: 'integer' },
    menuId: { type: ['string', 'null'] },
    json: { type: 'string' },
  },
  required: ['version', 'format', 'menuCount', 'menuId', 'json'],
});

export const KANDO_MENUS_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: MENUS_LIST_OP,
      displayName: 'List Kando radial pie menus',
      description:
        'Lists radial pie menus configured in the local Kando Studio workspace with optional search query, tag, and limit filters.',
      inputSchemaJson: MENUS_LIST_INPUT_SCHEMA,
      outputSchemaJson: MENUS_LIST_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: MENUS_EXPORT_JSON_OP,
      displayName: 'Export Kando menus as menus.json',
      description:
        'Exports the full local Kando menu library or a specific menu by menuId/menuName in authentic Kando v2 menus.json format.',
      inputSchemaJson: MENUS_EXPORT_INPUT_SCHEMA,
      outputSchemaJson: MENUS_EXPORT_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export interface KandoMenusStoreAdapter {
  readonly readMenus: () => readonly KandoMenu[];
}

function toMenuSummary(menu: KandoMenu): KandoMenuSummary {
  const stats = countMenuStats(menu);
  return {
    id: menu.id,
    name: menu.name,
    icon: menu.icon,
    shortcut: menu.shortcut,
    description: menu.description,
    tags: [...menu.tags],
    source: menu.source,
    topLevelWedges: menu.children.length,
    totalWedges: stats.totalWedges,
    submenuCount: stats.submenuCount,
  };
}

export function dispatchKandoMenusOperation(
  store: KandoMenusStoreAdapter,
  operation: string,
  inputJson: string,
): MenusListOutput | MenusExportJsonOutput {
  let parsedInput: Record<string, unknown> = {};
  if (inputJson && inputJson.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('KANDO_INVALID_INPUT');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('KANDO_INVALID_INPUT');
    }
    parsedInput = parsed as Record<string, unknown>;
  }

  const allMenus = store.readMenus();

  if (operation === MENUS_LIST_OP) {
    const query =
      typeof parsedInput.query === 'string' ? parsedInput.query.trim().toLowerCase() : '';
    const tag =
      typeof parsedInput.tag === 'string' ? parsedInput.tag.trim().toLowerCase() : '';
    const limit =
      typeof parsedInput.limit === 'number' &&
      Number.isFinite(parsedInput.limit) &&
      parsedInput.limit > 0
        ? Math.min(100, Math.floor(parsedInput.limit))
        : 50;

    const matched = allMenus.filter((menu) => {
      if (tag && !menu.tags.some((t) => t.toLowerCase() === tag)) {
        return false;
      }
      if (query) {
        const hay = `${menu.name} ${menu.description} ${menu.shortcut} ${menu.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return {
      totalMenus: allMenus.length,
      matchedCount: matched.length,
      menus: matched.slice(0, limit).map(toMenuSummary),
    };
  }

  if (operation === MENUS_EXPORT_JSON_OP) {
    const menuId =
      typeof parsedInput.menuId === 'string' && parsedInput.menuId.trim()
        ? parsedInput.menuId.trim()
        : null;
    const menuName =
      typeof parsedInput.menuName === 'string' && parsedInput.menuName.trim()
        ? parsedInput.menuName.trim().toLowerCase()
        : null;

    if (menuId || menuName) {
      const target = allMenus.find(
        (m) =>
          (menuId && m.id === menuId) ||
          (menuName && m.name.toLowerCase() === menuName),
      );
      if (!target) {
        throw new Error('KANDO_MENU_NOT_FOUND');
      }
      return {
        version: KANDO_SCHEMA_VERSION,
        format: 'kando-single-menu-v2',
        menuCount: 1,
        menuId: target.id,
        json: exportSingleMenuJson(target),
      };
    }

    return {
      version: KANDO_SCHEMA_VERSION,
      format: 'kando-menus-v2',
      menuCount: allMenus.length,
      menuId: null,
      json: exportKandoMenusJson(allMenus),
    };
  }

  throw new Error('KANDO_UNSUPPORTED_OPERATION');
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveKandoIntegrationProvider(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime check helper for integration setup, intentionally omitting `action`
 * because `NimiRequireRuntimeAction` does not define an integration action.
 */
export async function requireKandoIntegrationRuntime(
  options: {
    readonly silent?: boolean;
    readonly signal?: AbortSignal;
  } = {},
): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({
    feature: 'Kando Menus Integration',
    ...(options.silent !== undefined ? { silent: options.silent } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

export async function serveKandoMenusScope(
  provider: NimiAppIntegrationProvider,
  store: KandoMenusStoreAdapter,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: KANDO_MENUS_INTEGRATION_ID,
    displayName: KANDO_MENUS_DISPLAY_NAME,
    skill:
      'Inspect local Kando radial pie menus and export Kando v2 menus.json configurations.',
    operations: [...KANDO_MENUS_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('KANDO_TARGET_MISMATCH');
          }
          const payload = dispatchKandoMenusOperation(
            store,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^KANDO_[A-Z_]+$/u.test(cause.message)
              ? cause.message
              : 'KANDO_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.kando.menus.v1`
 * whenever a connected Runtime scope exposes `scope.client.integration`.
 */
export function attachKandoMenusProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly store?: KandoMenusStoreAdapter;
  } = {},
): () => void {
  const store: KandoMenusStoreAdapter = options.store ?? {
    readMenus: () => loadPersistedState().menus,
  };

  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveKandoIntegrationProvider(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveKandoMenusScope(provider, store, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
