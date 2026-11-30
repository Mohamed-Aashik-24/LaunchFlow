import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Layers, Check, Search, AppWindow, FolderOpen, AlertCircle } from 'lucide-react';
import type { StartupGroup, StartupItem } from '../types';

const GROUP_COLORS = [
  { name: 'Purple', value: '#7C5CFC' },
  { name: 'Rose', value: '#F43F5E' },
  { name: 'Blue', value: '#3B82F6' },
  { name: 'Emerald', value: '#10B981' },
  { name: 'Amber', value: '#F59E0B' },
  { name: 'Cyan', value: '#06B6D4' },
];

interface AddGroupStandaloneProps {
  groupId?: string | null;
}

export default function AddGroupStandalone({ groupId }: AddGroupStandaloneProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(GROUP_COLORS[0].value);
  const [runAtStartup, setRunAtStartup] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [items, setItems] = useState<StartupItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingGroup, setExistingGroup] = useState<StartupGroup | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const didInitialFitRef = useRef(false);

  useLayoutEffect(() => {
    if (loading || didInitialFitRef.current) return;
    const h = headerRef.current?.offsetHeight ?? 0;
    const f = fieldsRef.current?.offsetHeight ?? 0;
    const ft = footerRef.current?.offsetHeight ?? 0;
    if (h + f + ft > 0) {
      didInitialFitRef.current = true;
      window.launchflow.resizeSubwindow?.(Math.min(640, h + f + ft));
    }
  }, [loading]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        setLoading(true);
        const [allGroups, allItems] = await Promise.all([
          window.launchflow.getGroups(),
          window.launchflow.getStartupItems(),
        ]);
        if (!active) return;

        if (Array.isArray(allItems)) {
          setItems(allItems);
        }
        if (groupId && Array.isArray(allGroups)) {
          const found = allGroups.find((g) => g.id === groupId);
          if (found) {
            setExistingGroup(found);
            setName(found.name);
            setDescription(found.description || '');
            setColor(found.color || GROUP_COLORS[0].value);
            setRunAtStartup(Boolean(found.runAtStartup));
            setSelectedItemIds([...found.itemIds]);
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load group details');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [groupId]);

  const handleClose = () => {
    window.close();
  };

  const toggleItem = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, searchQuery]);

  const handleSelectAll = () => {
    if (selectedItemIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(filteredItems.map((i) => i.id));
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a group name');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = existingGroup
        ? await window.launchflow.updateGroup({
            ...existingGroup,
            name: name.trim(),
            description: description.trim() || undefined,
            color,
            runAtStartup,
            itemIds: selectedItemIds,
            updatedAt: new Date().toISOString(),
          })
        : await window.launchflow.addGroup({
            id: `grp_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`,
            name: name.trim(),
            description: description.trim() || undefined,
            color,
            runAtStartup,
            itemIds: selectedItemIds,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });

      if (res && !Array.isArray(res) && 'error' in res) {
        setError(String((res as { error: string }).error));
        setSaving(false);
        return;
      }

      window.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving group');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface-0 text-text-muted">
        <div className="flex flex-col items-center gap-3">
          <div className="w-6 h-6 border-2 border-accent-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs">Loading group settings…</p>
        </div>
      </div>
    );
  }

  const isAllSelected =
    filteredItems.length > 0 && selectedItemIds.length >= filteredItems.length;

  return (
    <div className="flex flex-col h-screen w-screen bg-surface-0 text-text-primary select-none overflow-hidden">
      {/* Window Header */}
      <div ref={headerRef} className="flex items-center px-5 py-3.5 bg-surface-1 border-b border-border drag shrink-0">
        <div className="flex items-center gap-3 no-drag">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center border"
            style={{
              backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
              borderColor: `color-mix(in srgb, ${color} 35%, transparent)`,
            }}
          >
            <Layers size={18} style={{ color }} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-text-primary leading-tight">
              {existingGroup ? 'Edit Group' : 'Create Group'}
            </h1>
            <p className="text-xs text-text-muted">
              {existingGroup
                ? 'Update group name, folder color, and bundled items'
                : 'Group applications and folders to launch or close together'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Form */}
      <form id="group-standalone-form" onSubmit={handleSave} className="flex-1 overflow-y-auto">
        <div ref={fieldsRef} className="px-5 py-4 space-y-3.5">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 p-3 bg-danger/10 border border-danger/30 rounded-xl text-danger text-xs"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="group-name-input" className="block text-xs font-semibold text-text-secondary mb-1.5">
              Group Name *
            </label>
            <input
              id="group-name-input"
              type="text"
              required
              autoComplete="off"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Work Essentials, Gaming Tools…"
              className="w-full bg-surface-input border border-border rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
            />
          </div>

          <div>
            <label htmlFor="group-desc-input" className="block text-xs font-semibold text-text-secondary mb-1.5">
              Description <span className="text-text-muted font-normal">(Optional)</span>
            </label>
            <input
              id="group-desc-input"
              type="text"
              autoComplete="off"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Core productivity apps launched at workday start…"
              className="w-full bg-surface-input border border-border rounded-xl px-3.5 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
            />
          </div>
        </div>

        {/* Run on Windows Startup Option */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-surface-input border border-border">
          <div>
            <label htmlFor="group-startup-checkbox" className="block text-xs font-semibold text-text-primary cursor-pointer">
              Run at Windows Startup
            </label>
            <p className="text-[11px] text-text-muted mt-0.5">
              Automatically launch all active items in this group when computer starts up
            </p>
          </div>
          <input
            id="group-startup-checkbox"
            type="checkbox"
            checked={runAtStartup}
            onChange={(e) => setRunAtStartup(e.target.checked)}
            className="w-4 h-4 rounded border-border text-accent-primary focus:ring-accent-primary focus:ring-offset-surface-0 cursor-pointer"
          />
        </div>

        {/* Color Palette */}
        <div>
          <span className="block text-xs font-semibold text-text-secondary mb-2">
            Folder Accent Color
          </span>
          <div className="flex items-center gap-3">
            {GROUP_COLORS.map((c) => {
              const isSelected = color === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  aria-label={`Select ${c.name} folder color`}
                  aria-pressed={isSelected}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-full transition-transform ${
                    isSelected
                      ? 'scale-110 ring-2 ring-text-primary ring-offset-2 ring-offset-surface-0'
                      : 'hover:scale-105 opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                >
                  {isSelected && <Check size={14} className="text-white drop-shadow" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Item Selection Checklist */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-text-secondary">Included Items</span>
              <span className="ml-2 text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-2 border border-border text-text-muted tabular-nums">
                {selectedItemIds.length} of {items.length} selected
              </span>
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-xs font-medium text-accent-primary hover:underline"
              >
                {isAllSelected ? 'Deselect all' : 'Select all'}
              </button>
            )}
          </div>

          {items.length > 3 && (
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-2.5 text-text-muted pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="group-items-filter" className="sr-only">
                Filter available apps and folders
              </label>
              <input
                id="group-items-filter"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter available apps and folders…"
                className="w-full bg-surface-input border border-border rounded-xl pl-8 pr-3.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
              />
            </div>
          )}

          {items.length === 0 ? (
            <div className="p-6 text-center bg-surface-2 border border-border rounded-xl">
              <p className="text-xs text-text-muted">No startup applications or folders found.</p>
              <p className="text-xs text-text-secondary mt-1">
                Add items from the Dashboard first to include them in this group.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-4 text-center bg-surface-2 border border-border rounded-xl">
              <p className="text-xs text-text-muted">No items matched “{searchQuery}”.</p>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {filteredItems.map((item) => {
                const isSelected = selectedItemIds.includes(item.id);
                const isApp = item.type === 'application';
                return (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-accent-soft border-accent-border text-text-primary'
                        : 'bg-surface-2 border-border hover:border-border-strong text-text-secondary'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleItem(item.id)}
                      className="rounded border-border text-accent-primary shrink-0"
                    />

                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isApp ? 'bg-accent-soft text-accent-primary' : 'bg-success/10 text-success'
                      }`}
                    >
                      {isApp ? (
                        <AppWindow size={14} aria-hidden="true" />
                      ) : (
                        <FolderOpen size={14} aria-hidden="true" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-text-primary truncate">
                          {item.name}
                        </p>
                        {!item.enabled && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-danger/10 text-danger">
                            Disabled
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted truncate mt-0.5">{item.path}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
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
          form="group-standalone-form"
          disabled={saving || !name.trim()}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-xl shadow-glow transition-colors disabled:opacity-40"
        >
          <Check size={14} aria-hidden="true" />
          <span>{saving ? 'Saving…' : existingGroup ? 'Save Changes' : 'Create Group'}</span>
        </button>
      </div>
    </div>
  );
}
