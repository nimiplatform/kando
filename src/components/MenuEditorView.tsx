import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Compass,
  Copy,
  Download,
  FolderPlus,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addWedgeToParent,
  countMenuStats,
  createWedgeItem,
  deleteWedgeById,
  findWedgeById,
  getActionKindLabel,
  getActionKindShortCode,
  reorderWedgeById,
  updateWedgeById,
} from '@/core/menu-tree';
import {
  ACCENT_SWATCHES,
  CURATED_EMOJIS,
  KANDO_THEME_LIST,
} from '@/core/presets';
import type {
  ActionKind,
  KandoMenu,
  KandoThemeConfig,
  KandoThemeId,
  WedgeItem,
} from '@/core/types';
import { RadialWheel } from './RadialWheel';

export interface MenuEditorViewProps {
  readonly menu: KandoMenu;
  readonly canDeleteMenu: boolean;
  readonly theme: KandoThemeConfig;
  readonly onUpdateMenu: (nextMenu: KandoMenu) => void;
  readonly onDuplicateMenu: () => void;
  readonly onDeleteMenu: () => void;
  readonly onChangeTheme: (themeId: KandoThemeId) => void;
  readonly onOpenImportExport: () => void;
}

const ACTION_KIND_OPTIONS: readonly ActionKind[] = [
  'command',
  'hotkey',
  'uri',
  'macro',
  'submenu',
];

export function MenuEditorView({
  menu,
  canDeleteMenu,
  theme,
  onUpdateMenu,
  onDuplicateMenu,
  onDeleteMenu,
  onChangeTheme,
  onOpenImportExport,
}: MenuEditorViewProps) {
  const [selectedWedgeId, setSelectedWedgeId] = useState<string | null>(
    menu.children[0]?.id ?? null,
  );
  const [previewSubmenuId, setPreviewSubmenuId] = useState<string | null>(null);

  // Keep selected wedge valid when switching active menus or deleting items
  useEffect(() => {
    if (selectedWedgeId && findWedgeById(menu.children, selectedWedgeId)) {
      return;
    }
    setSelectedWedgeId(menu.children[0]?.id ?? null);
    setPreviewSubmenuId(null);
  }, [menu, selectedWedgeId]);

  const selectedWedge = selectedWedgeId
    ? findWedgeById(menu.children, selectedWedgeId)
    : null;

  const stats = countMenuStats(menu);

  const previewSubmenu = previewSubmenuId
    ? findWedgeById(menu.children, previewSubmenuId)
    : null;
  const previewItems =
    previewSubmenu && previewSubmenu.kind === 'submenu'
      ? (previewSubmenu.children ?? [])
      : menu.children;

  const handleAddWedge = (parentSubmenuId: string | null, kind: ActionKind) => {
    const existingCount =
      parentSubmenuId === null
        ? menu.children.length
        : (findWedgeById(menu.children, parentSubmenuId)?.children?.length ?? 0);
    const nextColor =
      ACCENT_SWATCHES[existingCount % ACCENT_SWATCHES.length] ?? '#ec4899';
    const created = createWedgeItem({
      kind,
      name: kind === 'submenu' ? 'New Submenu' : `New ${getActionKindLabel(kind)}`,
      accentColor: nextColor,
      quickSelectKey: existingCount < 9 ? String(existingCount + 1) : undefined,
    });
    const updated = addWedgeToParent(menu, parentSubmenuId, created);
    onUpdateMenu(updated);
    setSelectedWedgeId(created.id);
    if (parentSubmenuId) {
      setPreviewSubmenuId(parentSubmenuId);
    }
  };

  const handleUpdateSelected = (patch: Partial<WedgeItem>) => {
    if (!selectedWedge) return;
    onUpdateMenu(updateWedgeById(menu, selectedWedge.id, patch));
  };

  const handleDeleteWedge = (wedgeId: string) => {
    const next = deleteWedgeById(menu, wedgeId);
    onUpdateMenu(next);
    if (selectedWedgeId === wedgeId) {
      setSelectedWedgeId(next.children[0]?.id ?? null);
    }
    if (previewSubmenuId === wedgeId) {
      setPreviewSubmenuId(null);
    }
  };

  const renderTreeRows = (items: readonly WedgeItem[], depth = 0) =>
    items.map((item, idx) => {
      const isSelected = selectedWedgeId === item.id;
      return (
        <div key={item.id} className="space-y-1">
          <div
            className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
              isSelected ? 'ring-1 ring-pink-500/60' : ''
            }`}
            style={{
              marginLeft: depth * 18,
              backgroundColor: isSelected
                ? 'var(--kd-accent-soft)'
                : 'var(--kd-surface-muted)',
              borderColor: isSelected ? 'var(--kd-accent)' : 'var(--kd-border)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setSelectedWedgeId(item.id);
                if (item.kind === 'submenu') {
                  setPreviewSubmenuId(item.id);
                } else if (depth === 0) {
                  setPreviewSubmenuId(null);
                }
              }}
              className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer bg-transparent border-0 p-0 text-inherit"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.accentColor ?? theme.defaultAccent }}
              />
              <span className="text-sm shrink-0">{item.icon}</span>
              <span className="text-xs font-semibold truncate">{item.name}</span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold kd-mono uppercase bg-black/15 text-[var(--kd-text-muted)] shrink-0">
                {getActionKindShortCode(item.kind)}
              </span>
              {typeof item.angle === 'number' && (
                <span className="text-[10px] kd-mono text-pink-500 shrink-0">
                  {item.angle}°
                </span>
              )}
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              {item.kind === 'submenu' && (
                <button
                  type="button"
                  title="Add child action wedge to submenu"
                  aria-label={`Add child to ${item.name}`}
                  onClick={() => handleAddWedge(item.id, 'hotkey')}
                  className="p-1 rounded hover:bg-[var(--kd-surface-hover)] text-[var(--kd-text-muted)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                title="Move earlier"
                aria-label={`Move ${item.name} up`}
                disabled={idx === 0}
                onClick={() => onUpdateMenu(reorderWedgeById(menu, item.id, 'up'))}
                className="p-1 rounded hover:bg-[var(--kd-surface-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Move later"
                aria-label={`Move ${item.name} down`}
                disabled={idx === items.length - 1}
                onClick={() => onUpdateMenu(reorderWedgeById(menu, item.id, 'down'))}
                className="p-1 rounded hover:bg-[var(--kd-surface-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Delete wedge"
                aria-label={`Delete ${item.name}`}
                onClick={() => handleDeleteWedge(item.id)}
                className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {item.kind === 'submenu' && item.children && item.children.length > 0 && (
            <div className="space-y-1">{renderTreeRows(item.children, depth + 1)}</div>
          )}
        </div>
      );
    });

  return (
    <div className="flex-1 min-h-0 overflow-y-auto kd-scrollbar p-4">
      <div className="max-w-[1280px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Column 1: Menu Settings + Recursive Menu Tree */}
        <div className="xl:col-span-5 space-y-4">
          {/* Menu Properties Card */}
          <section
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl">{menu.icon}</span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold m-0 truncate">Menu Properties</h2>
                  <p className="text-[11px] text-[var(--kd-text-muted)] m-0">
                    {stats.totalWedges} wedges · {stats.submenuCount} submenus
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onDuplicateMenu}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--kd-border-strong)' }}
                >
                  <Copy className="w-3 h-3" />
                  Clone
                </button>
                <button
                  type="button"
                  disabled={!canDeleteMenu}
                  onClick={onDeleteMenu}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                  Menu Name
                </span>
                <input
                  type="text"
                  value={menu.name}
                  onChange={(e) => onUpdateMenu({ ...menu, name: e.target.value })}
                  className="kd-input w-full px-2.5 py-1.5 text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                  Center Icon
                </span>
                <input
                  type="text"
                  value={menu.icon}
                  onChange={(e) =>
                    onUpdateMenu({ ...menu, icon: e.target.value.slice(0, 6) || '🌸' })
                  }
                  className="kd-input w-full px-2.5 py-1.5 text-xs text-center"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                  Trigger Shortcut
                </span>
                <input
                  type="text"
                  value={menu.shortcut}
                  onChange={(e) => onUpdateMenu({ ...menu, shortcut: e.target.value })}
                  placeholder="Ctrl+Space"
                  className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                  Tags (comma-separated)
                </span>
                <input
                  type="text"
                  value={menu.tags.join(', ')}
                  onChange={(e) =>
                    onUpdateMenu({
                      ...menu,
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  className="kd-input w-full px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>
          </section>

          {/* Menu Tree Card */}
          <section
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold m-0">Menu Tree &amp; Wedges</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="kd-add-wedge-btn"
                  onClick={() => handleAddWedge(null, 'hotkey')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Wedge
                </button>
                <button
                  type="button"
                  onClick={() => handleAddWedge(null, 'submenu')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--kd-border-strong)' }}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Add Submenu
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-[360px] overflow-y-auto kd-scrollbar pr-1">
              {menu.children.length === 0 ? (
                <div className="text-xs text-[var(--kd-text-muted)] py-6 text-center">
                  No wedges yet. Click &ldquo;Add Wedge&rdquo; to populate this radial ring.
                </div>
              ) : (
                renderTreeRows(menu.children, 0)
              )}
            </div>
          </section>
        </div>

        {/* Column 2: Selected Wedge Inspector */}
        <div className="xl:col-span-4 space-y-4">
          <section
            className="rounded-xl border p-4 space-y-3.5"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold m-0">Wedge Inspector</h2>
              {selectedWedge && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase kd-mono bg-pink-500/15 text-pink-500">
                  {getActionKindLabel(selectedWedge.kind)}
                </span>
              )}
            </div>

            {!selectedWedge ? (
              <div className="text-xs text-[var(--kd-text-muted)] py-8 text-center">
                Select any wedge or submenu from the tree to customize its action, fixed angle, icon, and accent color.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-2">
                  <label className="col-span-3 block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Label
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.name}
                      onChange={(e) => handleUpdateSelected({ name: e.target.value })}
                      className="kd-input w-full px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Icon
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.icon}
                      onChange={(e) =>
                        handleUpdateSelected({ icon: e.target.value.slice(0, 6) || '⚡' })
                      }
                      className="kd-input w-full px-2 py-1.5 text-xs text-center"
                    />
                  </label>
                </div>

                {/* Curated Emoji Chips */}
                <div className="flex flex-wrap gap-1">
                  {CURATED_EMOJIS.slice(0, 12).map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleUpdateSelected({ icon: emoji })}
                      className={`w-7 h-7 rounded-md text-sm flex items-center justify-center border cursor-pointer ${
                        selectedWedge.icon === emoji ? 'ring-1 ring-pink-500' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--kd-surface-muted)',
                        borderColor: 'var(--kd-border)',
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                {/* Action Kind Switcher */}
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                    Action Type
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {ACTION_KIND_OPTIONS.map((kind) => {
                      const active = selectedWedge.kind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => handleUpdateSelected({ kind })}
                          className={`px-1.5 py-1.5 rounded-md text-[10px] font-bold uppercase kd-mono border cursor-pointer ${
                            active ? 'text-white' : ''
                          }`}
                          style={{
                            backgroundColor: active
                              ? 'var(--kd-accent)'
                              : 'var(--kd-surface-muted)',
                            borderColor: active
                              ? 'var(--kd-accent)'
                              : 'var(--kd-border)',
                          }}
                        >
                          {getActionKindShortCode(kind)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Action Payload Field */}
                {selectedWedge.kind === 'command' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Shell Command
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.command ?? ''}
                      onChange={(e) => handleUpdateSelected({ command: e.target.value })}
                      placeholder="git status --short"
                      className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono"
                    />
                  </label>
                )}

                {selectedWedge.kind === 'hotkey' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Simulated Hotkey
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.shortcut ?? ''}
                      onChange={(e) => handleUpdateSelected({ shortcut: e.target.value })}
                      placeholder="Ctrl+Shift+P"
                      className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono"
                    />
                  </label>
                )}

                {selectedWedge.kind === 'uri' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      URI / Deep-Link
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.uri ?? ''}
                      onChange={(e) => handleUpdateSelected({ uri: e.target.value })}
                      placeholder="https://kando.menu/"
                      className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono"
                    />
                  </label>
                )}

                {selectedWedge.kind === 'macro' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Macro Sequence
                    </span>
                    <input
                      type="text"
                      value={selectedWedge.macro ?? ''}
                      onChange={(e) => handleUpdateSelected({ macro: e.target.value })}
                      placeholder="Alt+Shift+F -> Ctrl+S"
                      className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono"
                    />
                  </label>
                )}

                {selectedWedge.kind === 'submenu' && (
                  <div
                    className="rounded-lg border p-2.5 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--kd-surface-muted)',
                      borderColor: 'var(--kd-border)',
                    }}
                  >
                    <span className="text-xs text-[var(--kd-text-muted)]">
                      {selectedWedge.children?.length ?? 0} child wedges in this submenu
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddWedge(selectedWedge.id, 'hotkey')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-pink-500 border border-pink-500/40 hover:bg-pink-500/10 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add Child
                    </button>
                  </div>
                )}

                {/* Fixed Angle Override + Quick-Select Key */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--kd-text-muted)] inline-flex items-center gap-1">
                        <Compass className="w-3 h-3" />
                        Wedge Angle
                      </span>
                      <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={typeof selectedWedge.angle === 'number'}
                          onChange={(e) =>
                            handleUpdateSelected({
                              angle: e.target.checked ? 0 : undefined,
                            })
                          }
                        />
                        Fixed
                      </label>
                    </div>
                    {typeof selectedWedge.angle === 'number' ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={359}
                          value={selectedWedge.angle}
                          onChange={(e) =>
                            handleUpdateSelected({ angle: Number(e.target.value) })
                          }
                          className="flex-1 accent-pink-500"
                        />
                        <span className="text-[11px] kd-mono w-9 text-right">
                          {selectedWedge.angle}°
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--kd-text-subtle)] py-1">
                        Auto-distributed
                      </div>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                      Quick-Select Key
                    </span>
                    <input
                      type="text"
                      maxLength={1}
                      value={selectedWedge.quickSelectKey ?? ''}
                      onChange={(e) =>
                        handleUpdateSelected({
                          quickSelectKey: e.target.value.slice(0, 1) || undefined,
                        })
                      }
                      placeholder="1"
                      className="kd-input w-full px-2.5 py-1.5 text-xs kd-mono text-center"
                    />
                  </label>
                </div>

                {/* Accent Color Swatches */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[var(--kd-text-muted)]">
                    Wedge Accent Color
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ACCENT_SWATCHES.map((swatch) => {
                      const active =
                        (selectedWedge.accentColor ?? theme.defaultAccent).toLowerCase() ===
                        swatch.toLowerCase();
                      return (
                        <button
                          key={swatch}
                          type="button"
                          aria-label={`Set wedge color ${swatch}`}
                          onClick={() => handleUpdateSelected({ accentColor: swatch })}
                          className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                            active ? 'scale-110 border-white shadow' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Column 3: Live Mini Preview, Theme Selector & menus.json Portability */}
        <div className="xl:col-span-3 space-y-4">
          {/* Live Preview */}
          <section
            className="rounded-xl border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">Live Ring Preview</span>
              {previewSubmenuId && (
                <button
                  type="button"
                  onClick={() => setPreviewSubmenuId(null)}
                  className="text-[11px] font-semibold text-pink-500 hover:underline cursor-pointer bg-transparent border-0 p-0"
                >
                  Show Root
                </button>
              )}
            </div>
            <div
              className="rounded-lg p-2 flex items-center justify-center"
              style={{ background: theme.stageBackground }}
            >
              <RadialWheel
                compact
                interactive={false}
                centerName={previewSubmenu ? previewSubmenu.name : menu.name}
                centerIcon={previewSubmenu ? previewSubmenu.icon : menu.icon}
                items={previewItems}
                theme={theme}
                selectedWedgeId={selectedWedgeId}
              />
            </div>
          </section>

          {/* Visual Theme Selector */}
          <section
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-pink-500" />
              <h2 className="text-xs font-bold m-0">Visual Wheel Theme</h2>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {KANDO_THEME_LIST.map((preset) => {
                const active = preset.id === theme.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeTheme(preset.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      active ? 'ring-1 ring-pink-500' : ''
                    }`}
                    style={{
                      backgroundColor: active
                        ? 'var(--kd-accent-soft)'
                        : 'var(--kd-surface-muted)',
                      borderColor: active ? 'var(--kd-accent)' : 'var(--kd-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className="text-[10px] text-[var(--kd-text-muted)] truncate">
                        {preset.subtitle}
                      </div>
                    </div>
                    <span
                      className="w-5 h-5 rounded-full shrink-0 border border-white/40"
                      style={{
                        background: `linear-gradient(135deg, ${preset.centerFillStart}, ${preset.trailColor})`,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Authentic menus.json Portability */}
          <section
            className="rounded-xl border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--kd-surface)',
              borderColor: 'var(--kd-border)',
            }}
          >
            <h2 className="text-xs font-bold m-0">Kando menus.json</h2>
            <p className="text-[11px] text-[var(--kd-text-muted)] m-0 leading-relaxed">
              Import or export authentic Kando v2 `menus.json` files compatible with desktop Kando.
            </p>
            <button
              type="button"
              onClick={onOpenImportExport}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
              style={{ borderColor: 'var(--kd-border-strong)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Import / Export menus.json
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
