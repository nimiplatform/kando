import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  FileJson,
  Plus,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { AiMenuDesignerDrawer } from '@/components/AiMenuDesignerDrawer';
import { GestureStageView } from '@/components/GestureStageView';
import { ImportExportModal } from '@/components/ImportExportModal';
import { KandoLogo } from '@/components/KandoLogo';
import { MenuEditorView } from '@/components/MenuEditorView';
import {
  cloneMenu,
  countMenuStats,
  createBlankMenu,
  createKandoId,
  getLevelAtPath,
  getWedgeActionPayload,
  isLeafActionKind,
} from '@/core/menu-tree';
import { KANDO_THEME_LIST, KANDO_THEMES } from '@/core/presets';
import { loadPersistedState, savePersistedState } from '@/core/storage';
import type {
  GestureLogEntry,
  KandoMenu,
  KandoThemeId,
  PersistedKandoState,
  TriggerMethod,
  WedgeItem,
} from '@/core/types';
import { attachKandoMenusProvider } from '@/nimi/menus-provider';
import {
  attachPassiveNimiLifecycle,
  type RequireRuntimeFn,
} from '@/nimi/runtime';

export type KandoWorkspaceView = 'stage' | 'editor';

export interface AppProps {
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export function App({ requireRuntimeFn }: AppProps = {}) {
  const [state, setState] = useState<PersistedKandoState>(() => loadPersistedState());
  const [activeView, setActiveView] = useState<KandoWorkspaceView>('stage');
  const [submenuPathIds, setSubmenuPathIds] = useState<readonly string[]>([]);
  const [submenuEntryAngles, setSubmenuEntryAngles] = useState<readonly number[]>([]);
  const [latestToast, setLatestToast] = useState<GestureLogEntry | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);

  const liveMenusRef = useRef(state.menus);
  liveMenusRef.current = state.menus;

  // Persist local menus, active menu, theme, and gesture log to localStorage
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Passive Nimi lifecycle + passive cross-app integration provider.
  // Never invokes `requireNimiRuntime` on boot; retains all local data on disconnects.
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle();
    const detachProvider = attachKandoMenusProvider({
      store: {
        readMenus: () => liveMenusRef.current,
      },
    });
    return () => {
      detachProvider();
      detachLifecycle();
    };
  }, []);

  const activeMenu = useMemo(
    () =>
      state.menus.find((m) => m.id === state.activeMenuId) ?? state.menus[0]!,
    [state.activeMenuId, state.menus],
  );

  const activeTheme = KANDO_THEMES[state.themeId] ?? KANDO_THEMES['sakura-neon'];

  const handleSelectMenu = useCallback((menuId: string) => {
    setState((prev) => ({ ...prev, activeMenuId: menuId }));
    setSubmenuPathIds([]);
    setSubmenuEntryAngles([]);
  }, []);

  const handleSelectWedge = useCallback(
    (
      item: WedgeItem,
      meta: { readonly method: TriggerMethod; readonly angleDeg: number },
    ) => {
      if (item.kind === 'submenu') {
        setSubmenuPathIds((prev) => [...prev, item.id]);
        setSubmenuEntryAngles((prev) => [...prev, meta.angleDeg]);
        return;
      }

      if (!isLeafActionKind(item.kind)) return;

      const level = getLevelAtPath(activeMenu, submenuPathIds);
      const entry: GestureLogEntry = {
        id: createKandoId('log'),
        timestamp: new Date().toISOString(),
        menuId: activeMenu.id,
        menuName: activeMenu.name,
        path: [...level.breadcrumbs.map((b) => b.name), item.name],
        itemId: item.id,
        itemName: item.name,
        icon: item.icon,
        kind: item.kind,
        payload: getWedgeActionPayload(item),
        triggerMethod: meta.method,
        angleDeg: meta.angleDeg,
      };

      setLatestToast(entry);
      setState((prev) => ({
        ...prev,
        gestureLog: [entry, ...prev.gestureLog].slice(0, 60),
      }));
    },
    [activeMenu, submenuPathIds],
  );

  const handleGoBack = useCallback((_method: TriggerMethod) => {
    setSubmenuPathIds((prev) => prev.slice(0, -1));
    setSubmenuEntryAngles((prev) => prev.slice(0, -1));
  }, []);

  const handleJumpBreadcrumb = useCallback((depthIndex: number) => {
    setSubmenuPathIds((prev) => prev.slice(0, depthIndex));
    setSubmenuEntryAngles((prev) => prev.slice(0, depthIndex));
  }, []);

  const handleClearLog = useCallback(() => {
    setLatestToast(null);
    setState((prev) => ({ ...prev, gestureLog: [] }));
  }, []);

  const handleUpdateActiveMenu = useCallback((nextMenu: KandoMenu) => {
    setState((prev) => ({
      ...prev,
      menus: prev.menus.map((m) => (m.id === nextMenu.id ? nextMenu : m)),
    }));
  }, []);

  const handleCreateMenu = useCallback(() => {
    const created = createBlankMenu(`Radial Ring ${state.menus.length + 1}`);
    setState((prev) => ({
      ...prev,
      menus: [...prev.menus, created],
      activeMenuId: created.id,
    }));
    setSubmenuPathIds([]);
    setSubmenuEntryAngles([]);
    setActiveView('editor');
  }, [state.menus.length]);

  const handleDuplicateActiveMenu = useCallback(() => {
    const copied = cloneMenu(activeMenu);
    setState((prev) => ({
      ...prev,
      menus: [...prev.menus, copied],
      activeMenuId: copied.id,
    }));
    setSubmenuPathIds([]);
    setSubmenuEntryAngles([]);
  }, [activeMenu]);

  const handleDeleteActiveMenu = useCallback(() => {
    if (state.menus.length <= 1) return;
    setState((prev) => {
      const remaining = prev.menus.filter((m) => m.id !== activeMenu.id);
      if (remaining.length === 0) return prev;
      return {
        ...prev,
        menus: remaining,
        activeMenuId: remaining[0]!.id,
      };
    });
    setSubmenuPathIds([]);
    setSubmenuEntryAngles([]);
  }, [activeMenu.id, state.menus.length]);

  const handleChangeTheme = useCallback((themeId: KandoThemeId) => {
    setState((prev) => ({ ...prev, themeId }));
  }, []);

  const handleImportMenus = useCallback(
    (imported: readonly KandoMenu[], mode: 'merge' | 'replace') => {
      if (imported.length === 0) return;
      setState((prev) => {
        const nextMenus =
          mode === 'replace' ? [...imported] : [...prev.menus, ...imported];
        return {
          ...prev,
          menus: nextMenus,
          activeMenuId: imported[0]!.id,
        };
      });
      setSubmenuPathIds([]);
      setSubmenuEntryAngles([]);
    },
    [],
  );

  const handleSaveAiMenu = useCallback((aiMenu: KandoMenu) => {
    setState((prev) => ({
      ...prev,
      menus: [aiMenu, ...prev.menus],
      activeMenuId: aiMenu.id,
    }));
    setSubmenuPathIds([]);
    setSubmenuEntryAngles([]);
    setActiveView('stage');
  }, []);

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--kd-bg)', color: 'var(--kd-text)' }}
    >
      {/* Top Studio Header Bar — clean product chrome, zero Nimi status clutter */}
      <header
        className="h-14 shrink-0 px-3.5 border-b flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--kd-chrome)',
          borderColor: 'var(--kd-border)',
        }}
      >
        {/* Left: Authentic Kando Brand + Menu Count */}
        <div className="flex items-center gap-2.5 min-w-0">
          <KandoLogo size={30} className="shrink-0 drop-shadow-xs" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-tight m-0 truncate">
                Kando
              </h1>
              <span
                data-testid="kd-menu-count"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold kd-mono border shrink-0"
                style={{
                  backgroundColor: 'var(--kd-accent-soft)',
                  borderColor: 'var(--kd-border-strong)',
                  color: 'var(--kd-accent)',
                }}
              >
                {state.menus.length} {state.menus.length === 1 ? 'Menu' : 'Menus'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--kd-text-muted)] m-0 hidden sm:block truncate">
              Radial Pie-Menu Designer &amp; Gesture Simulator
            </p>
          </div>
        </div>

        {/* Center: Primary View Switcher */}
        <nav
          aria-label="Kando workspace views"
          className="flex items-center p-1 rounded-xl border gap-1"
          style={{
            backgroundColor: 'var(--kd-surface-muted)',
            borderColor: 'var(--kd-border)',
          }}
        >
          <button
            type="button"
            data-testid="kd-nav-stage"
            onClick={() => setActiveView('stage')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeView === 'stage' ? 'text-white shadow-xs' : 'text-[var(--kd-text-muted)]'
            }`}
            style={
              activeView === 'stage'
                ? { background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)' }
                : undefined
            }
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Gesture Stage</span>
          </button>
          <button
            type="button"
            data-testid="kd-nav-editor"
            onClick={() => setActiveView('editor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeView === 'editor' ? 'text-white shadow-xs' : 'text-[var(--kd-text-muted)]'
            }`}
            style={
              activeView === 'editor'
                ? { background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)' }
                : undefined
            }
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Menu Editor</span>
          </button>
        </nav>

        {/* Right: Quick Theme Select, menus.json, and On-Demand AI Designer Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Select Kando wheel theme"
            value={state.themeId}
            onChange={(e) => handleChangeTheme(e.target.value as KandoThemeId)}
            className="kd-input px-2 py-1.5 text-xs font-semibold hidden md:block cursor-pointer"
          >
            {KANDO_THEME_LIST.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setImportExportOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
            style={{ borderColor: 'var(--kd-border-strong)' }}
          >
            <FileJson className="w-3.5 h-3.5 text-pink-500" />
            <span className="hidden sm:inline">menus.json</span>
          </button>

          <button
            type="button"
            data-testid="kd-open-ai-btn"
            onClick={() => setAiDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer shadow-xs hover:opacity-95 transition-opacity"
            style={{
              background: 'linear-gradient(135deg, #9333ea 0%, #ec4899 100%)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Designer</span>
          </button>
        </div>
      </header>

      {/* Main Workspace: Left Menu Shelf + Active View */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Menu Library Sidebar */}
        <aside
          className="w-[228px] xl:w-[248px] shrink-0 border-r hidden md:flex flex-col"
          style={{
            backgroundColor: 'var(--kd-surface)',
            borderColor: 'var(--kd-border)',
          }}
        >
          <div
            className="px-3 py-2.5 border-b flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--kd-border)' }}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kd-text-muted)]">
              Radial Menus
            </span>
            <button
              type="button"
              onClick={handleCreateMenu}
              aria-label="Create new radial menu"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
              style={{ borderColor: 'var(--kd-border-strong)' }}
            >
              <Plus className="w-3 h-3" />
              New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto kd-scrollbar p-2.5 space-y-1.5">
            {state.menus.map((menu) => {
              const isSelected = menu.id === activeMenu.id;
              const stats = countMenuStats(menu);
              return (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => handleSelectMenu(menu.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                    isSelected ? 'ring-1 ring-pink-500/60' : ''
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--kd-accent-soft)'
                      : 'var(--kd-surface-muted)',
                    borderColor: isSelected ? 'var(--kd-accent)' : 'var(--kd-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base shrink-0">{menu.icon}</span>
                      <span className="text-xs font-bold truncate">{menu.name}</span>
                    </div>
                    {menu.source === 'ai' && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-purple-500/20 text-purple-400 shrink-0">
                        AI
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[var(--kd-text-muted)] kd-mono">
                    <span className="truncate">{menu.shortcut || 'No key'}</span>
                    <span className="shrink-0">
                      {menu.children.length}w · {stats.submenuCount}sub
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Mobile Compact Menu Bar */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div
            className="md:hidden px-3 py-2 border-b flex items-center gap-2 overflow-x-auto"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            {state.menus.map((menu) => {
              const active = menu.id === activeMenu.id;
              return (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => handleSelectMenu(menu.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? 'var(--kd-accent-soft)'
                      : 'var(--kd-surface-muted)',
                    borderColor: active ? 'var(--kd-accent)' : 'var(--kd-border)',
                  }}
                >
                  <span>{menu.icon}</span>
                  <span>{menu.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleCreateMenu}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--kd-border-strong)' }}
            >
              <Plus className="w-3 h-3" />
              New
            </button>
          </div>

          {activeView === 'stage' ? (
            <GestureStageView
              menu={activeMenu}
              theme={activeTheme}
              submenuPathIds={submenuPathIds}
              submenuEntryAngles={submenuEntryAngles}
              gestureLog={state.gestureLog}
              latestToast={latestToast}
              onSelectWedge={handleSelectWedge}
              onGoBack={handleGoBack}
              onJumpBreadcrumb={handleJumpBreadcrumb}
              onClearLog={handleClearLog}
              onSwitchToEditor={() => setActiveView('editor')}
            />
          ) : (
            <MenuEditorView
              menu={activeMenu}
              canDeleteMenu={state.menus.length > 1}
              theme={activeTheme}
              onUpdateMenu={handleUpdateActiveMenu}
              onDuplicateMenu={handleDuplicateActiveMenu}
              onDeleteMenu={handleDeleteActiveMenu}
              onChangeTheme={handleChangeTheme}
              onOpenImportExport={() => setImportExportOpen(true)}
            />
          )}
        </div>
      </div>

      {/* On-Demand Slide-Over AI Workflow Menu Designer Drawer */}
      <AiMenuDesignerDrawer
        open={aiDrawerOpen}
        existingMenuNames={state.menus.map((m) => m.name)}
        theme={activeTheme}
        {...(requireRuntimeFn ? { requireRuntimeFn } : {})}
        onClose={() => setAiDrawerOpen(false)}
        onSaveMenu={handleSaveAiMenu}
      />

      {/* Authentic Kando menus.json Import / Export Modal */}
      <ImportExportModal
        open={importExportOpen}
        menus={state.menus}
        activeMenu={activeMenu}
        onClose={() => setImportExportOpen(false)}
        onImportMenus={handleImportMenus}
      />
    </div>
  );
}
