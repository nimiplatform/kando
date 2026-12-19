import { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileJson, Upload, X } from 'lucide-react';
import {
  exportKandoMenusJson,
  exportSingleMenuJson,
  importKandoMenusJson,
} from '@/core/kando-json';
import type { KandoMenu } from '@/core/types';

export interface ImportExportModalProps {
  readonly open: boolean;
  readonly menus: readonly KandoMenu[];
  readonly activeMenu: KandoMenu;
  readonly onClose: () => void;
  readonly onImportMenus: (menus: readonly KandoMenu[], mode: 'merge' | 'replace') => void;
}

export function ImportExportModal({
  open,
  menus,
  activeMenu,
  onClose,
  onImportMenus,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [exportScope, setExportScope] = useState<'all' | 'active'>('all');
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exportPayload = useMemo(
    () =>
      exportScope === 'all'
        ? exportKandoMenusJson(menus)
        : exportSingleMenuJson(activeMenu),
    [activeMenu, exportScope, menus],
  );

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(exportPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportPayload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      exportScope === 'all'
        ? 'menus.json'
        : `${activeMenu.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.kando.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
        setImportError(null);
        setImportSuccess(null);
      }
    };
    reader.readAsText(file);
  };

  const handleApplyImport = () => {
    setImportError(null);
    setImportSuccess(null);
    try {
      const parsed = importKandoMenusJson(importText);
      onImportMenus(parsed.menus, importMode);
      setImportSuccess(
        `Imported ${parsed.menus.length} Kando menu${parsed.menus.length === 1 ? '' : 's'} (schema ${parsed.detectedVersion}).`,
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import JSON.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Kando menus.json Import and Export"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl flex flex-col max-h-[86vh] overflow-hidden"
        style={{
          backgroundColor: 'var(--kd-surface)',
          borderColor: 'var(--kd-border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--kd-border)' }}
        >
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-pink-500" />
            <h2 className="text-sm font-bold m-0">Kando menus.json Portability</h2>
          </div>
          <button
            type="button"
            aria-label="Close Import Export Modal"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--kd-surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className="px-4 pt-3 flex items-center gap-2 border-b pb-2.5"
          style={{ borderColor: 'var(--kd-border)' }}
        >
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'export' ? 'text-white' : 'text-[var(--kd-text-muted)]'
            }`}
            style={{
              backgroundColor:
                tab === 'export' ? 'var(--kd-accent)' : 'var(--kd-surface-muted)',
            }}
          >
            Export menus.json
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'import' ? 'text-white' : 'text-[var(--kd-text-muted)]'
            }`}
            style={{
              backgroundColor:
                tab === 'import' ? 'var(--kd-accent)' : 'var(--kd-surface-muted)',
            }}
          >
            Import menus.json
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex-1 overflow-y-auto kd-scrollbar space-y-3">
          {tab === 'export' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="export-scope"
                      checked={exportScope === 'all'}
                      onChange={() => setExportScope('all')}
                    />
                    All menus ({menus.length})
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="export-scope"
                      checked={exportScope === 'active'}
                      onChange={() => setExportScope('active')}
                    />
                    Active menu ({activeMenu.name})
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--kd-border-strong)' }}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                    style={{
                      background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download JSON
                  </button>
                </div>
              </div>

              <pre
                className="rounded-xl border p-3 text-[11px] kd-mono overflow-auto max-h-[340px] kd-scrollbar m-0"
                style={{
                  backgroundColor: 'var(--kd-surface-muted)',
                  borderColor: 'var(--kd-border)',
                }}
              >
                {exportPayload}
              </pre>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                    />
                    Append to Library
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="import-mode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    Replace Library
                  </label>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border hover:bg-[var(--kd-surface-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--kd-border-strong)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose .json File
                  </button>
                </div>
              </div>

              <textarea
                rows={10}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='Paste Kando v1/v2 menus.json (`{ "version": "3.1.0", "menus": [...] }`) or an exported single menu...'
                className="kd-input w-full p-3 text-xs kd-mono resize-y"
              />

              {importError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-500 text-xs"
                >
                  {importError}
                </div>
              )}

              {importSuccess && (
                <div
                  role="status"
                  className="p-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-xs"
                >
                  {importSuccess}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, #b83b76 0%, #ec4899 100%)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import into Kando Studio
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
