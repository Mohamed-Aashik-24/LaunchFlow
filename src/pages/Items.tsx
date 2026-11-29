import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  AppWindow,
  FolderPlus,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Pencil,
  Trash2,
  Clock,
  FolderOpen,
  Layers,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Calendar,
  SlidersHorizontal,
} from 'lucide-react';
import type { AppSettings, StartupGroup, StartupItem } from '../types';
import Header from '../components/Header';

type ItemFilter = 'all' | 'application' | 'folder';
type SortField = 'default' | 'name' | 'updatedAt';
type SortOrder = 'asc' | 'desc';

interface ItemsProps {
  settings: AppSettings | null;
  dataVersion: number;
}

function extractError(res: unknown): string | null {
  if (res && typeof res === 'object' && 'error' in res) {
    const err = (res as { error?: unknown }).error;
    if (typeof err === 'string' && err.trim()) return err;
  }
  return null;
}

export default function Items({ settings, dataVersion }: ItemsProps) {
  const [items, setItems] = useState<StartupItem[]>([]);
  const [groups, setGroups] = useState<StartupGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ItemFilter>('all');

  // Sorting state
  const [sortField, setSortField] = useState<SortField>('default');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  // Drag and drop state
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [fetchedItems, fetchedGroups] = await Promise.all([
        window.launchflow.getStartupItems(),
        window.launchflow.getGroups(),
      ]);

      const itemErr = extractError(fetchedItems);
      const grpErr = extractError(fetchedGroups);
      if (itemErr || grpErr) {
        const msg = itemErr || grpErr || 'Failed to load items';
        setLoadError(msg);
        showToast(msg, 'error');
      }

      if (Array.isArray(fetchedItems)) setItems(fetchedItems);
      if (Array.isArray(fetchedGroups)) setGroups(fetchedGroups);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error loading items';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, dataVersion]);

  const handleAddApp = useCallback(async () => {
    try {
      const res = await window.launchflow.openAddItemWindow('application');
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Add Application window', 'error');
    }
  }, [showToast]);

  const handleAddFolder = useCallback(async () => {
    try {
      const res = await window.launchflow.openAddItemWindow('folder');
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Add Folder window', 'error');
    }
  }, [showToast]);

  const handleEditItem = useCallback(
    async (item: StartupItem) => {
      try {
        const res = await window.launchflow.openAddItemWindow(item.type, item.id);
        const err = extractError(res);
        if (err) showToast(err, 'error');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to open Edit window', 'error');
      }
    },
    [showToast]
  );

  const handleRemoveItem = useCallback(
    async (item: StartupItem) => {
      const confirmed = await window.launchflow.openConfirmWindow({
        title: 'Remove Startup Item',
        message: `Remove “${item.name}” from LaunchFlow? Its Windows startup shortcut will also be removed.`,
        confirmLabel: 'Remove',
        confirmVariant: 'danger',
      });
      if (!confirmed) return;

      try {
        const res = await window.launchflow.removeStartupItem(item.id);
        if (Array.isArray(res)) {
          setItems(res);
          showToast(`Removed “${item.name}”`);
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast(`Failed to remove: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const groupsByItemId = useMemo(() => {
    const map = new Map<string, StartupGroup[]>();
    for (const grp of groups) {
      for (const id of grp.itemIds) {
        const list = map.get(id) ?? [];
        list.push(grp);
        map.set(id, list);
      }
    }
    return map;
  }, [groups]);

  const appCount = useMemo(() => items.filter((i) => i.type === 'application').length, [items]);
  const folderCount = items.length - appCount;
  const compactMode = Boolean(settings?.compactMode);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Filter items by type and search query
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (activeFilter !== 'all' && item.type !== activeFilter) return false;
      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.path.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [items, activeFilter, normalizedQuery]);

  // Sort filtered items based on sortField and sortOrder
  const sortedItems = useMemo(() => {
    if (sortField === 'default') {
      return filteredItems;
    }

    const list = [...filteredItems];
    return list.sort((a, b) => {
      if (sortField === 'name') {
        const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        return sortOrder === 'asc' ? cmp : -cmp;
      }
      if (sortField === 'updatedAt') {
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
      }
      return 0;
    });
  }, [filteredItems, sortField, sortOrder]);

  // Handle reordering up/down with arrow buttons
  const handleMove = useCallback(
    async (item: StartupItem, direction: 'up' | 'down') => {
      const currentIndex = items.findIndex((i) => i.id === item.id);
      if (currentIndex === -1) return;
      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= items.length) return;

      const newItems = [...items];
      const [moved] = newItems.splice(currentIndex, 1);
      newItems.splice(targetIndex, 0, moved);

      // Optimistic update
      setItems(newItems);
      // Automatically switch to default order so user sees their custom position
      if (sortField !== 'default') {
        setSortField('default');
      }

      try {
        const res = await window.launchflow.reorderStartupItems(newItems.map((i) => i.id));
        if (Array.isArray(res)) {
          setItems(res);
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast('Failed to save item order', 'error');
      }
    },
    [items, sortField, showToast]
  );

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedItemId(id);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverItemId !== id) {
      setDragOverItemId(id);
    }
  };

  const handleDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggedItemId;
    setDraggedItemId(null);
    setDragOverItemId(null);

    if (!sourceId || sourceId === targetId) return;

    const sourceIndex = items.findIndex((i) => i.id === sourceId);
    const targetIndex = items.findIndex((i) => i.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const newItems = [...items];
    const [moved] = newItems.splice(sourceIndex, 1);
    newItems.splice(targetIndex, 0, moved);

    setItems(newItems);
    if (sortField !== 'default') {
      setSortField('default');
    }

    try {
      const res = await window.launchflow.reorderStartupItems(newItems.map((i) => i.id));
      if (Array.isArray(res)) {
        setItems(res);
        showToast(`Moved “${moved.name}”`);
      } else {
        const err = extractError(res);
        if (err) showToast(err, 'error');
      }
    } catch (err) {
      showToast('Failed to save item order', 'error');
    }
  };

  const handleDragEnd = () => {
    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  const filterTabs: { id: ItemFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All Items', count: items.length },
    { id: 'application', label: 'Applications', count: appCount },
    { id: 'folder', label: 'Folders', count: folderCount },
  ];

  return (
    <div className="w-full p-6 space-y-5 animate-fade-in">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`glass-surface fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-medium animate-slide-in ${
            toast.type === 'success'
              ? 'border-success/35 text-success'
              : 'border-danger/35 text-danger'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : (
            <XCircle size={15} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <Header
        title="Apps & Folders"
        subtitle={`${appCount} applications · ${folderCount} folders configured (launch & close from Dashboard)`}
        actions={
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={handleAddApp}
              className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors duration-150 whitespace-nowrap"
            >
              <AppWindow size={15} aria-hidden="true" />
              <span>Add App</span>
            </button>
            <button
              type="button"
              onClick={handleAddFolder}
              className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-success bg-success/10 hover:bg-success/20 border border-success/25 rounded-lg transition-colors duration-150 whitespace-nowrap"
            >
              <FolderPlus size={15} aria-hidden="true" />
              <span>Add Folder</span>
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              aria-label="Refresh items"
              title="Refresh items"
              className="inline-flex items-center justify-center w-9 h-9 text-text-muted hover:text-text-primary bg-surface-2 hover:bg-surface-3 border border-border rounded-lg transition-colors duration-150"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            </button>
          </div>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 bg-danger/10 border border-danger/30 rounded-xl text-danger text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-2.5 py-1 rounded-lg bg-danger/15 hover:bg-danger/25 font-semibold transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filter Tabs + Search + Sorting Bar */}
      <div className="flex flex-col gap-3 bg-surface-1 border border-border rounded-xl p-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Filter tabs */}
          <div
            role="tablist"
            aria-label="Filter items by type"
            className="inline-flex items-center gap-1.5 overflow-x-auto"
          >
            {filterTabs.map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-accent-soft text-accent-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/60'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-accent-primary' : 'text-text-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search box */}
          <div className="relative flex-1 sm:max-w-xs min-w-[180px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="items-search" className="sr-only">
              Search apps and folders
            </label>
            <input
              id="items-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search apps or folders…"
              className="w-full h-8 bg-surface-input border border-border rounded-lg pl-9 pr-3 text-[13px] text-text-primary placeholder:text-text-muted focus:border-accent-primary"
            />
          </div>
        </div>

        {/* Sorting Bar */}
        <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-border/60 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <SlidersHorizontal size={13} className="text-text-muted" aria-hidden="true" />
            <span className="font-medium text-text-secondary">Sort by:</span>
            
            {/* Default sort */}
            <button
              type="button"
              onClick={() => setSortField('default')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                sortField === 'default'
                  ? 'bg-accent-primary text-white shadow-sm'
                  : 'bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border'
              }`}
            >
              Default (Custom)
            </button>

            {/* Name sort */}
            <div className="inline-flex rounded-md border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  if (sortField !== 'name') {
                    setSortField('name');
                    setSortOrder('asc');
                  } else {
                    setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  }
                }}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium transition-colors ${
                  sortField === 'name'
                    ? 'bg-accent-soft text-accent-primary font-semibold'
                    : 'bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary'
                }`}
                title="Sort alphabetically by Name"
              >
                <span>Name</span>
                {sortField === 'name' && (
                  sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                )}
              </button>
            </div>

            {/* Last Edit Date sort */}
            <div className="inline-flex rounded-md border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  if (sortField !== 'updatedAt') {
                    setSortField('updatedAt');
                    setSortOrder('desc'); // Most recent first by default
                  } else {
                    setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors ${
                  sortField === 'updatedAt'
                    ? 'bg-accent-soft text-accent-primary font-semibold'
                    : 'bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary'
                }`}
                title="Sort by Date of Last Edit"
              >
                <Calendar size={12} />
                <span>Last Edit</span>
                {sortField === 'updatedAt' && (
                  sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                )}
              </button>
            </div>

            {sortField !== 'default' && (
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono uppercase bg-surface-2 hover:bg-surface-3 border border-border text-text-primary transition-colors"
                title="Toggle Ascending / Descending order"
              >
                <span>{sortOrder === 'asc' ? 'Ascending (A-Z / Oldest)' : 'Descending (Z-A / Newest)'}</span>
                {sortOrder === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
              </button>
            )}
          </div>

          <div className="text-[11px] text-text-muted hidden md:flex items-center gap-1.5">
            <GripVertical size={12} className="text-text-muted" />
            <span>Drag items or use arrows to arrange position</span>
          </div>
        </div>
      </div>

      {/* Item List */}
      {loading && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl">
          <RefreshCw size={22} className="animate-spin text-accent-primary mb-3" aria-hidden="true" />
          <p className="text-sm text-text-secondary">Loading applications and folders…</p>
        </div>
      ) : sortedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
          <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
            <AppWindow size={22} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary mb-1">
            {normalizedQuery ? 'No matching items' : 'No applications or folders yet'}
          </h3>
          <p className="text-xs text-text-muted max-w-md mb-5">
            {normalizedQuery
              ? `Nothing matched “${searchQuery}”.`
              : 'Add startup applications or folders here, organize them into groups, and launch them from Dashboard.'}
          </p>
          {!normalizedQuery && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleAddApp}
                className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
              >
                <AppWindow size={15} aria-hidden="true" />
                <span>Add App</span>
              </button>
              <button
                type="button"
                onClick={handleAddFolder}
                className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-success bg-success/10 hover:bg-success/20 border border-success/25 rounded-lg transition-colors"
              >
                <FolderPlus size={15} aria-hidden="true" />
                <span>Add Folder</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-surface-2 border border-border rounded-xl shadow-card divide-y divide-border-light overflow-hidden">
          {sortedItems.map((item, index) => {
            const isApp = item.type === 'application';
            const Icon = isApp ? AppWindow : FolderOpen;
            const itemGroups = groupsByItemId.get(item.id) ?? [];
            const isFirst = index === 0;
            const isLast = index === sortedItems.length - 1;
            const isBeingDragged = draggedItemId === item.id;
            const isDragTarget = dragOverItemId === item.id;

            // Format last edit date
            const editDate = item.updatedAt || item.createdAt;
            const formattedDate = editDate
              ? new Date(editDate).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Unknown';

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => handleDragStart(e, item.id)}
                onDragOver={(e) => handleDragOver(e, item.id)}
                onDrop={(e) => handleDrop(e, item.id)}
                onDragEnd={handleDragEnd}
                className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2 transition-all duration-150 hover:bg-surface-3/60 ${
                  compactMode ? 'px-3 py-2.5' : 'px-4 py-3'
                } ${isBeingDragged ? 'opacity-40 bg-surface-3/80' : ''} ${
                  isDragTarget ? 'border-t-2 border-accent-primary bg-accent-soft/20' : ''
                }`}
              >
                <div className="flex items-center gap-2 sm:gap-3 min-w-[200px] flex-1 overflow-hidden">
                  {/* Drag Handle & Up/Down Movement Arrows */}
                  <div className="flex items-center gap-0.5 shrink-0 text-text-muted">
                    <div
                      className="p-1 rounded cursor-grab active:cursor-grabbing hover:bg-surface-3 hover:text-text-primary transition-colors"
                      title="Drag to reposition item"
                      aria-label="Drag handle"
                    >
                      <GripVertical size={16} />
                    </div>
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => handleMove(item, 'up')}
                        disabled={isFirst}
                        aria-label="Move item up"
                        title="Move item up"
                        className="p-0.5 rounded hover:bg-surface-3 hover:text-accent-primary disabled:opacity-20 disabled:pointer-events-none transition-colors"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(item, 'down')}
                        disabled={isLast}
                        aria-label="Move item down"
                        title="Move item down"
                        className="p-0.5 rounded hover:bg-surface-3 hover:text-accent-primary disabled:opacity-20 disabled:pointer-events-none transition-colors"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`flex items-center justify-center rounded-xl shrink-0 ${
                      compactMode ? 'w-8 h-8' : 'w-9 h-9'
                    } ${
                      isApp ? 'bg-accent-soft text-accent-primary' : 'bg-success/10 text-success'
                    }`}
                  >
                    <Icon size={compactMode ? 16 : 18} aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                    <h4
                      className="text-sm font-medium text-text-primary truncate max-w-full"
                      title={item.path}
                    >
                      {item.name}
                    </h4>
                    <span className="font-mono text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-surface-3 text-text-muted border border-border shrink-0">
                      {isApp ? 'App' : 'Folder'}
                    </span>
                    {item.delay > 0 && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] font-medium bg-warning/10 text-warning shrink-0 tabular-nums"
                        title={`Launches after ${item.delay}s delay`}
                      >
                        <Clock size={11} aria-hidden="true" />
                        {item.delay}s
                      </span>
                    )}
                    {itemGroups.map((grp) => (
                      <span
                        key={grp.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface-1 text-text-secondary border border-border shrink-0"
                      >
                        <Layers size={10} style={{ color: grp.color || 'var(--accent-primary)' }} aria-hidden="true" />
                        {grp.name}
                      </span>
                    ))}
                    <span
                      className="text-[11px] text-text-muted/70 ml-auto hidden lg:inline-block"
                      title={`Last edited: ${editDate || 'Unknown'}`}
                    >
                      Edited {formattedDate}
                    </span>
                  </div>
                </div>

                {/* Config-only controls: Edit and Remove */}
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleEditItem(item)}
                    aria-label={`Edit ${item.name}`}
                    title={`Edit ${item.name} in dedicated window`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium bg-surface-2 hover:bg-accent-soft text-text-primary hover:text-accent-primary border border-border hover:border-accent-border transition-colors duration-150"
                  >
                    <Pencil size={14} aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item)}
                    aria-label={`Remove ${item.name}`}
                    title={`Remove ${item.name} from LaunchFlow`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-danger bg-danger/10 hover:bg-danger/20 border border-danger/25 transition-colors duration-150"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
