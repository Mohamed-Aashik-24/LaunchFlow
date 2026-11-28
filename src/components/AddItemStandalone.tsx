import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { AppWindow, FolderOpen, FolderSearch, Check, Clock } from 'lucide-react';
import type { StartupItem } from '../types';

const DELAY_OPTIONS = [
  { label: 'No delay', value: 0 },
  { label: '5 seconds', value: 5 },
  { label: '10 seconds', value: 10 },
  { label: '15 seconds', value: 15 },
  { label: '30 seconds', value: 30 },
  { label: '60 seconds', value: 60 },
];

interface AddItemStandaloneProps {
  mode: 'application' | 'folder';
  itemId?: string | null;
}

export default function AddItemStandalone({ mode, itemId }: AddItemStandaloneProps) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [delay, setDelay] = useState(0);
  const [customDelay, setCustomDelay] = useState('');
  const [useCustomDelay, setUseCustomDelay] = useState(false);
  const [args, setArgs] = useState('');
  const [startMinimized, setStartMinimized] = useState(false);
  const [pathError, setPathError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(itemId));
  const [editItem, setEditItem] = useState<StartupItem | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (loading) return;
    const h = headerRef.current?.offsetHeight ?? 0;
    const f = fieldsRef.current?.offsetHeight ?? 0;
    const ft = footerRef.current?.offsetHeight ?? 0;
    if (h + f + ft > 0) {
      window.launchflow.resizeSubwindow?.(h + f + ft);
    }
  }, [loading, mode, useCustomDelay, pathError]);

  useEffect(() => {
    if (!itemId) return;
    let active = true;

    window.launchflow
      .getStartupItems()
      .then((items) => {
        if (!active) return;
        if (Array.isArray(items)) {
          const found = items.find((i) => i.id === itemId);
          if (found) {
            setEditItem(found);
            setName(found.name);
            setPath(found.path);
            setArgs(found.arguments || '');
            setStartMinimized(found.startMinimized);
            const isPreset = DELAY_OPTIONS.some((o) => o.value === found.delay);
            if (isPreset) {
              setDelay(found.delay);
              setUseCustomDelay(false);
            } else {
              setDelay(-1);
              setCustomDelay(String(found.delay));
              setUseCustomDelay(true);
            }
          }
        } else if (items && typeof items === 'object' && 'error' in items) {
          setPathError(String((items as { error: string }).error));
        }
      })
      .catch((err) => {
        if (active) {
          setPathError(err instanceof Error ? err.message : 'Unable to load item');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [itemId]);

  const handleBrowse = useCallback(async () => {
    try {
      const result =
        mode === 'application'
          ? await window.launchflow.selectApplication()
          : await window.launchflow.selectFolder();
      if (result && 'error' in result) {
        setPathError(String((result as { error: string }).error));
      } else if (result) {
        setPath(result.path);
        if (!name) setName(result.name);
        setPathError('');
      }
    } catch (err) {
      setPathError(err instanceof Error ? err.message : 'Browse failed');
    }
  }, [mode, name]);

  const handleClose = () => {
    window.close();
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!name.trim()) return;
    if (!path.trim()) {
      setPathError('Path is required');
      return;
    }

    setSaving(true);
    setPathError('');

    try {
      const validation = await window.launchflow.validatePath(path.trim());
      if (!validation.valid) {
        setPathError(validation.error || 'Invalid file or folder path');
        setSaving(false);
        return;
      }

      let finalDelay = delay;
      if (useCustomDelay) {
        const parsed = parseInt(customDelay, 10);
        finalDelay = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
      }

      const res = editItem
        ? await window.launchflow.updateStartupItem({
            ...editItem,
            name: name.trim(),
            path: path.trim(),
            type: mode,
            delay: finalDelay,
            arguments: args.trim(),
            startMinimized,
          })
        : await window.launchflow.addStartupItem({
            name: name.trim(),
            path: path.trim(),
            type: mode,
            enabled: true,
            delay: finalDelay,
            arguments: args.trim(),
            startMinimized,
          });

      if (res && !Array.isArray(res) && 'error' in res) {
        setPathError(res.error);
        setSaving(false);
        return;
      }

      window.close();
    } catch (err) {
      setPathError(err instanceof Error ? err.message : 'Failed to save item');
      setSaving(false);
    }
  };

  const Icon = mode === 'application' ? AppWindow : FolderOpen;

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface-0 text-text-muted">
        <p className="text-sm">Loading…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-surface-0 text-text-primary select-none overflow-hidden">
      {/* Header */}
      <div ref={headerRef} className="flex items-center px-5 py-3.5 bg-surface-1 border-b border-border drag shrink-0">
        <div className="flex items-center gap-3 no-drag">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              mode === 'application'
                ? 'bg-accent-soft text-accent-primary'
                : 'bg-success/10 text-success'
            }`}
          >
            <Icon size={18} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-text-primary">
              {editItem
                ? `Edit ${mode === 'application' ? 'Application' : 'Folder'}`
                : `Add ${mode === 'application' ? 'Application' : 'Folder'}`}
            </h1>
            <p className="text-xs text-text-muted">
              {mode === 'application'
                ? 'Configure executable to run at Windows login'
                : 'Configure directory to open in File Explorer'}
            </p>
          </div>
        </div>
      </div>

      {/* Form Content */}
      <form id="add-item-form" onSubmit={handleSave} className="flex-1 overflow-y-auto">
        <div ref={fieldsRef} className="px-5 py-4 space-y-3.5">
        <div>
          <label htmlFor="item-name-input" className="block text-xs font-semibold text-text-secondary mb-1.5">
            Display Name *
          </label>
          <input
            id="item-name-input"
            type="text"
            required
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={mode === 'application' ? 'e.g. Visual Studio Code…' : 'e.g. OneDrive…'}
            className="w-full bg-surface-input border border-border rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
          />
        </div>

        <div>
          <label htmlFor="item-path-input" className="block text-xs font-semibold text-text-secondary mb-1.5">
            Target Path *
          </label>
          <div className="flex gap-2">
            <input
              id="item-path-input"
              type="text"
              required
              autoComplete="off"
              spellCheck={false}
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setPathError('');
              }}
              placeholder={
                mode === 'application'
                  ? 'C:\\Path\\To\\Application.exe…'
                  : 'C:\\Path\\To\\Folder…'
              }
              className={`flex-1 bg-surface-input border rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder:text-text-muted ${
                pathError ? 'border-danger focus:border-danger' : 'border-border focus:border-accent-primary'
              }`}
            />
            <button
              type="button"
              onClick={handleBrowse}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-surface-3 hover:bg-surface-2 border border-border rounded-xl text-xs font-semibold text-text-primary transition-colors shrink-0"
            >
              <FolderSearch size={14} aria-hidden="true" />
              <span>Browse</span>
            </button>
          </div>
          {pathError && (
            <p role="alert" className="text-xs text-danger mt-1.5 font-medium">
              {pathError}
            </p>
          )}
        </div>

        <div>
          <span className="block text-xs font-semibold text-text-secondary mb-1.5">
            Launch Delay
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {DELAY_OPTIONS.map((opt) => {
              const selected = !useCustomDelay && delay === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setDelay(opt.value);
                    setUseCustomDelay(false);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-medium border text-center transition-colors ${
                    selected
                      ? 'bg-accent-soft border-accent-border text-accent-primary'
                      : 'bg-surface-2 border-border text-text-muted hover:text-text-primary hover:border-border-strong'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              aria-pressed={useCustomDelay}
              onClick={() => {
                setDelay(-1);
                setUseCustomDelay(true);
              }}
              className={`py-1.5 px-3 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-colors ${
                useCustomDelay
                  ? 'bg-accent-soft border-accent-border text-accent-primary'
                  : 'bg-surface-2 border-border text-text-muted hover:text-text-primary'
              }`}
            >
              <Clock size={12} aria-hidden="true" />
              <span>Custom Delay (sec)</span>
            </button>
            {useCustomDelay && (
              <>
                <label htmlFor="custom-delay-input" className="sr-only">
                  Custom delay in seconds
                </label>
                <input
                  id="custom-delay-input"
                  type="number"
                  min={0}
                  max={3600}
                  value={customDelay}
                  onChange={(e) => setCustomDelay(e.target.value)}
                  placeholder="Seconds…"
                  className="w-24 bg-surface-input border border-border rounded-xl px-3 py-1.5 text-xs text-text-primary focus:border-accent-primary tabular-nums"
                />
              </>
            )}
          </div>
        </div>

        {mode === 'application' && (
          <div>
            <label htmlFor="item-args-input" className="block text-xs font-semibold text-text-secondary mb-1.5">
              Launch Arguments (Optional)
            </label>
            <input
              id="item-args-input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={args}
              onChange={(e) => setArgs(e.target.value)}
              placeholder="e.g. --hidden or --profile-directory=Default…"
              className="w-full bg-surface-input border border-border rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
            />
          </div>
        )}

        {mode === 'application' && (
          <label className="flex items-center gap-3 p-3 bg-surface-2 border border-border rounded-xl cursor-pointer select-none hover:border-border-strong transition-colors">
            <input
              type="checkbox"
              checked={startMinimized}
              onChange={(e) => setStartMinimized(e.target.checked)}
              className="rounded border-border text-accent-primary"
            />
            <div>
              <p className="text-xs font-semibold text-text-primary">Start minimized</p>
              <p className="text-[11px] text-text-muted">
                Launch the application minimized in the taskbar/tray
              </p>
            </div>
          </label>
        )}
        </div>
      </form>

      {/* Footer Actions */}
      <div ref={footerRef} className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-surface-1 border-t border-border shrink-0">
        <button
          type="button"
          onClick={handleClose}
          className="px-4 py-2 text-xs font-medium text-text-secondary hover:text-text-primary bg-surface-3 rounded-xl transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="add-item-form"
          disabled={saving || !name.trim() || !path.trim()}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-xl shadow-glow transition-colors disabled:opacity-40"
        >
          <Check size={14} aria-hidden="true" />
          <span>
            {saving
              ? 'Saving…'
              : editItem
              ? 'Save Changes'
              : `Add ${mode === 'application' ? 'Application' : 'Folder'}`}
          </span>
        </button>
      </div>
    </div>
  );
}
