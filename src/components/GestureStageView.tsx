import { useEffect } from 'react';
import {
  ChevronRight,
  Command,
  CornerUpLeft,
  History,
  Keyboard,
  MousePointerClick,
  Pencil,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import { getActionKindLabel, getLevelAtPath } from '@/core/menu-tree';
import type {
  GestureLogEntry,
  KandoMenu,
  KandoThemeConfig,
  TriggerMethod,
  WedgeItem,
} from '@/core/types';
import { RadialWheel } from './RadialWheel';

export interface GestureStageViewProps {
  readonly menu: KandoMenu;
  readonly theme: KandoThemeConfig;
  readonly submenuPathIds: readonly string[];
  readonly submenuEntryAngles: readonly number[];
  readonly gestureLog: readonly GestureLogEntry[];
  readonly latestToast: GestureLogEntry | null;
  readonly onSelectWedge: (
    item: WedgeItem,
    meta: { readonly method: TriggerMethod; readonly angleDeg: number },
  ) => void;
  readonly onGoBack: (method: TriggerMethod) => void;
  readonly onJumpBreadcrumb: (depthIndex: number) => void;
  readonly onClearLog: () => void;
  readonly onSwitchToEditor: () => void;
}

function triggerMethodBadge(entry: GestureLogEntry): string {
  if (entry.triggerMethod === 'gesture') {
    return entry.angleDeg !== undefined ? `Gesture ${entry.angleDeg}°` : 'Gesture';
  }
  if (entry.triggerMethod === 'keyboard') {
    return 'Key';
  }
  return entry.angleDeg !== undefined ? `Click ${entry.angleDeg}°` : 'Click';
}

export function GestureStageView({
  menu,
  theme,
  submenuPathIds,
  submenuEntryAngles,
  gestureLog,
  latestToast,
  onSelectWedge,
  onGoBack,
  onJumpBreadcrumb,
  onClearLog,
  onSwitchToEditor,
}: GestureStageViewProps) {
  const level = getLevelAtPath(menu, submenuPathIds);
  const lastEntryAngle =
    submenuEntryAngles.length > 0
      ? submenuEntryAngles[submenuEntryAngles.length - 1]
      : undefined;
  const parentBackAngle =
    lastEntryAngle !== undefined ? (lastEntryAngle + 180) % 360 : 180;

  // Quick-select keyboard shortcuts & Escape back-navigation on the Gesture Stage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape' || e.key === 'Backspace') {
        if (level.depth > 0) {
          e.preventDefault();
          onGoBack('keyboard');
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const pressed = e.key.toLowerCase();
      const matched = level.items.find(
        (item) => item.quickSelectKey?.toLowerCase() === pressed,
      );
      if (matched) {
        e.preventDefault();
        onSelectWedge(matched, { method: 'keyboard', angleDeg: 0 });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [level.depth, level.items, onGoBack, onSelectWedge]);

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Main Interactive Radial Stage */}
      <section
        className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden"
        style={{ background: theme.stageBackground }}
      >
        {/* Top Stage Overlay Bar: Breadcrumbs & Controls */}
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 z-10">
          <nav
            aria-label="Submenu breadcrumb trail"
            className="flex flex-wrap items-center gap-1 text-xs"
          >
            {level.breadcrumbs.map((crumb, idx) => {
              const isCurrent = idx === level.breadcrumbs.length - 1;
              return (
                <span key={`${crumb.id ?? 'root'}-${idx}`} className="inline-flex items-center gap-1">
                  {idx > 0 && (
                    <ChevronRight
                      className="w-3.5 h-3.5 opacity-60"
                      style={{ color: theme.subLabelColor }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onJumpBreadcrumb(idx)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      isCurrent ? 'ring-1' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: isCurrent
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(255,255,255,0.05)',
                      color: theme.labelColor,
                      borderColor: theme.wedgeStroke,
                    }}
                  >
                    <span>{crumb.icon}</span>
                    <span>{crumb.name}</span>
                  </button>
                </span>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold kd-mono border"
              style={{
                backgroundColor: 'rgba(0,0,0,0.2)',
                borderColor: theme.wedgeStroke,
                color: theme.subLabelColor,
              }}
            >
              <Command className="w-3 h-3" />
              {menu.shortcut || 'Unbound'}
            </span>

            {level.depth > 0 && (
              <button
                type="button"
                onClick={() => onGoBack('click')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: theme.wedgeFill,
                  borderColor: theme.wedgeStroke,
                  color: theme.labelColor,
                }}
              >
                <CornerUpLeft className="w-3.5 h-3.5" />
                Up Level
              </button>
            )}

            <button
              type="button"
              onClick={onSwitchToEditor}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: theme.wedgeFill,
                borderColor: theme.wedgeStroke,
                color: theme.labelColor,
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Ring
            </button>
          </div>
        </div>

        {/* Centerpiece Live SVG Pie-Menu Wheel */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 pb-3 relative">
          <RadialWheel
            testId="kd-radial-svg"
            centerName={level.parentName}
            centerIcon={level.parentIcon}
            centerSubtext={menu.shortcut || 'Drag out'}
            items={level.items}
            theme={theme}
            canGoBack={level.depth > 0}
            parentBackAngle={parentBackAngle}
            onSelectWedge={onSelectWedge}
            onGoBack={onGoBack}
          />

          {/* Compact Gesture Hint Strip */}
          <div
            className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] px-3 py-1.5 rounded-full border"
            style={{
              backgroundColor:
                theme.polarity === 'light'
                  ? 'rgba(255,252,247,0.85)'
                  : 'rgba(12,10,20,0.58)',
              borderColor: theme.wedgeStroke,
              color: theme.subLabelColor,
            }}
          >
            <span className="inline-flex items-center gap-1">
              <MousePointerClick className="w-3.5 h-3.5" />
              Click wedge or press-drag-release marking stroke
            </span>
            <span className="inline-flex items-center gap-1">
              <Keyboard className="w-3.5 h-3.5" />
              Keys 1–{Math.max(1, level.items.length)} quick-select · Esc back
            </span>
          </div>
        </div>

        {/* Floating Action Trigger Toast */}
        {latestToast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="kd-action-toast"
            className="mx-4 mb-3 px-3.5 py-2.5 rounded-xl border shadow-lg flex items-center justify-between gap-3"
            style={{
              backgroundColor:
                theme.polarity === 'light'
                  ? 'rgba(255, 251, 244, 0.96)'
                  : 'rgba(18, 13, 32, 0.92)',
              borderColor: theme.trailColor,
              color: theme.labelColor,
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg shrink-0">{latestToast.icon}</span>
              <div className="min-w-0">
                <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
                  <span>{latestToast.itemName}</span>
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase kd-mono"
                    style={{
                      backgroundColor: 'rgba(236, 72, 153, 0.2)',
                      color: theme.trailColor,
                    }}
                  >
                    {getActionKindLabel(latestToast.kind)}
                  </span>
                </div>
                <div
                  className="text-[11px] kd-mono truncate"
                  style={{ color: theme.subLabelColor }}
                >
                  {latestToast.payload}
                </div>
              </div>
            </div>
            <span
              className="px-2 py-0.5 rounded-md text-[10px] font-semibold kd-mono shrink-0 border"
              style={{
                borderColor: theme.wedgeStroke,
                color: theme.subLabelColor,
              }}
            >
              {triggerMethodBadge(latestToast)}
            </span>
          </div>
        )}
      </section>

      {/* Right Rail: Action Trigger & Marking Gesture Log */}
      <aside
        className="w-full lg:w-[300px] xl:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l flex flex-col max-h-[230px] lg:max-h-none"
        style={{
          backgroundColor: 'var(--kd-surface)',
          borderColor: 'var(--kd-border)',
        }}
      >
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--kd-border)' }}
        >
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-pink-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider m-0">
              Gesture &amp; Action Log
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {level.depth > 0 && (
              <button
                type="button"
                title="Reset to root ring"
                onClick={() => onJumpBreadcrumb(0)}
                className="p-1 rounded hover:bg-[var(--kd-surface-hover)] text-[var(--kd-text-muted)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {gestureLog.length > 0 && (
              <button
                type="button"
                onClick={onClearLog}
                aria-label="Clear gesture log"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[var(--kd-text-muted)] hover:bg-[var(--kd-surface-hover)] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto kd-scrollbar p-3 space-y-2">
          {gestureLog.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-4 text-center space-y-1.5"
              style={{ borderColor: 'var(--kd-border-strong)' }}
            >
              <Zap className="w-5 h-5 mx-auto text-pink-500 opacity-80" />
              <div className="text-xs font-semibold">Ready for Marking Gestures</div>
              <p className="text-[11px] text-[var(--kd-text-muted)] m-0 leading-relaxed">
                Click any wedge, drag outward from the center hub, or press a quick-select key to simulate hotkeys, commands, URIs, and macros.
              </p>
            </div>
          ) : (
            gestureLog.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border p-2.5 space-y-1"
                style={{
                  backgroundColor: 'var(--kd-surface-muted)',
                  borderColor: 'var(--kd-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm shrink-0">{entry.icon}</span>
                    <span className="text-xs font-bold truncate">{entry.itemName}</span>
                  </div>
                  <span className="text-[10px] kd-mono text-[var(--kd-text-subtle)] shrink-0">
                    {triggerMethodBadge(entry)}
                  </span>
                </div>

                <div className="text-[11px] kd-mono text-pink-500 truncate">
                  {entry.payload}
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--kd-text-subtle)]">
                  <span className="truncate">{entry.path.join(' › ')}</span>
                  <span className="shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
