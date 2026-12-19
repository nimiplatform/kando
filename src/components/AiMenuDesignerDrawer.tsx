import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PlusCircle,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { countMenuStats, getActionKindShortCode, getWedgeActionPayload } from '@/core/menu-tree';
import type { KandoMenu, KandoThemeConfig } from '@/core/types';
import {
  MENU_DESIGNER_SLOT_ID,
  runMenuDesignerWithAi,
  SAMPLE_DESIGNER_PROMPT,
  type AiDesignedMenuResult,
} from '@/nimi/designer';
import type { RequireRuntimeFn } from '@/nimi/runtime';
import { RadialWheel } from './RadialWheel';

export interface AiMenuDesignerDrawerProps {
  readonly open: boolean;
  readonly existingMenuNames: readonly string[];
  readonly theme: KandoThemeConfig;
  readonly requireRuntimeFn?: RequireRuntimeFn;
  readonly onClose: () => void;
  readonly onSaveMenu: (menu: KandoMenu) => void;
}

export function AiMenuDesignerDrawer({
  open,
  existingMenuNames,
  theme,
  requireRuntimeFn,
  onClose,
  onSaveMenu,
}: AiMenuDesignerDrawerProps) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [result, setResult] = useState<AiDesignedMenuResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedToLibrary, setSavedToLibrary] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsGenerating(false);
    }
  }, [open]);

  if (!open) return null;

  const handleLoadSample = () => {
    setPrompt(SAMPLE_DESIGNER_PROMPT);
    setErrorMessage(null);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
  };

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMessage('Describe your workflow or click "Load Sample Prompt" first.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setErrorMessage(null);
    setStreamPreview('');
    setResult(null);
    setSavedToLibrary(false);

    const outcome = await runMenuDesignerWithAi({
      context: { prompt: trimmed, existingMenuNames },
      signal: controller.signal,
      onDelta: (_delta, accumulated) => {
        setStreamPreview(accumulated);
      },
      ...(requireRuntimeFn ? { requireRuntimeFn } : {}),
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setIsGenerating(false);

    if (outcome.status === 'completed') {
      setResult(outcome.result);
      setErrorMessage(null);
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    } else if (outcome.status === 'connection-required') {
      // `<nimi-shell>` slides open Nimi Center on demand; keep the drawer calm.
      setErrorMessage(null);
    }
  };

  const handleSave = () => {
    if (!result || savedToLibrary) return;
    onSaveMenu(result.menu);
    setSavedToLibrary(true);
  };

  const stats = result ? countMenuStats(result.menu) : null;

  return (
    <div
      data-testid="kd-ai-drawer"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-[450px] flex flex-col border-l shadow-2xl"
      style={{
        backgroundColor: 'var(--kd-surface)',
        borderColor: 'var(--kd-border-strong)',
      }}
    >
      {/* Header */}
      <div
        className="px-4 py-3 border-b flex items-start justify-between gap-3"
        style={{ borderColor: 'var(--kd-border)' }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-pink-500 shrink-0" />
            <h2 className="text-sm font-bold m-0 truncate">
              AI Workflow Menu Designer
            </h2>
          </div>
          <p className="text-xs text-[var(--kd-text-muted)] mt-0.5 mb-0">
            Generate ergonomic 5–8 wedge Kando pie menus with nested submenus.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close AI Workflow Menu Designer"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-[var(--kd-surface-hover)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ONLY location `<nimi-model-pill>` is mounted in Kando */}
      <div
        className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--kd-surface-muted)',
          borderColor: 'var(--kd-border)',
        }}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--kd-text-muted)] kd-mono">
          Model Slot · menu_designer
        </span>
        <nimi-model-pill slot-id={MENU_DESIGNER_SLOT_ID}></nimi-model-pill>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto kd-scrollbar p-4 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="kd-ai-prompt-input" className="text-xs font-semibold">
              Describe Your Workflow
            </label>
            <button
              type="button"
              data-testid="kd-ai-sample-btn"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors hover:border-pink-400 text-pink-500"
              style={{
                backgroundColor: 'var(--kd-surface-muted)',
                borderColor: 'var(--kd-border-strong)',
              }}
            >
              <Wand2 className="w-3 h-3" />
              Load Sample Prompt
            </button>
          </div>

          <textarea
            id="kd-ai-prompt-input"
            data-testid="kd-ai-input"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Build a 6-wedge video editing ring with timeline cuts, color grading submenu, audio ducking macro, and export shortcut..."
            className="kd-input w-full p-2.5 text-xs leading-relaxed resize-none"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="kd-ai-generate-btn"
              disabled={isGenerating}
              onClick={() => void handleGenerate()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-60 transition-opacity"
              style={{
                background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)',
              }}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Designing Radial Menu...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Radial Menu
                </>
              )}
            </button>

            {isGenerating && (
              <button
                type="button"
                onClick={handleCancel}
                className="px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer"
                style={{ borderColor: 'var(--kd-border-strong)' }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div
            data-testid="kd-ai-error"
            role="alert"
            className="flex items-start gap-2 p-3 rounded-lg border bg-rose-500/12 border-rose-500/40 text-rose-500 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="leading-snug">{errorMessage}</div>
          </div>
        )}

        {/* Live Stream Preview */}
        {isGenerating && streamPreview && (
          <div
            className="rounded-lg border p-2.5 text-[11px] kd-mono max-h-36 overflow-y-auto kd-scrollbar text-[var(--kd-text-muted)]"
            style={{
              backgroundColor: 'var(--kd-surface-muted)',
              borderColor: 'var(--kd-border)',
            }}
          >
            {streamPreview.slice(-460)}
          </div>
        )}

        {/* Structured AI-Designed Radial Menu Result */}
        {result && stats && (
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: 'var(--kd-surface-muted)',
              borderColor: 'var(--kd-border-strong)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl shrink-0">{result.menu.icon}</span>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-pink-500">
                    AI Radial Draft
                  </div>
                  <h3 className="text-sm font-extrabold m-0 truncate">
                    {result.menu.name}
                  </h3>
                </div>
              </div>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-bold kd-mono border shrink-0"
                style={{ borderColor: 'var(--kd-border-strong)' }}
              >
                {result.menu.shortcut}
              </span>
            </div>

            <p className="text-xs text-[var(--kd-text-muted)] leading-relaxed m-0">
              {result.rationale}
            </p>

            {/* Mini Radial Preview */}
            <div
              className="rounded-lg p-2 flex items-center justify-center"
              style={{ background: theme.stageBackground }}
            >
              <RadialWheel
                compact
                interactive={false}
                centerName={result.menu.name}
                centerIcon={result.menu.icon}
                items={result.menu.children}
                theme={theme}
              />
            </div>

            {/* Wedge Breakdown */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--kd-text-muted)]">
                {result.menu.children.length} Top Wedges · {stats.submenuCount} Submenus ·{' '}
                {stats.totalWedges} Total Items
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto kd-scrollbar pr-1">
                {result.menu.children.map((wedge) => (
                  <div
                    key={wedge.id}
                    className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: 'var(--kd-surface)',
                      borderColor: 'var(--kd-border)',
                    }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{wedge.icon}</span>
                      <span className="font-semibold truncate">{wedge.name}</span>
                    </div>
                    <span className="text-[10px] kd-mono text-[var(--kd-text-muted)] truncate max-w-[160px]">
                      {getActionKindShortCode(wedge.kind)} · {getWedgeActionPayload(wedge)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 1-Click Save Menu to Kando Library */}
            <button
              type="button"
              data-testid="kd-ai-save-btn"
              disabled={savedToLibrary}
              onClick={handleSave}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-75 transition-opacity hover:opacity-95"
              style={{
                background: savedToLibrary
                  ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                  : 'linear-gradient(135deg, #9333ea 0%, #ec4899 100%)',
              }}
            >
              {savedToLibrary ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Saved &amp; Loaded on Wheel
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  Save Menu to Kando Library
                </>
              )}
            </button>
          </div>
        )}

        <p className="text-[11px] text-[var(--kd-text-subtle)] leading-snug m-0">
          AI menu drafts are generated on demand via your configured Nimi Runtime model slot
          (&#96;menu_designer&#96;). All saved menus stay stored locally in this browser.
        </p>
      </div>
    </div>
  );
}
