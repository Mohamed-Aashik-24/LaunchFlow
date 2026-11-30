import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Package,
  CheckCircle2,
  XCircle,
  AppWindow,
  FolderOpen,
  Layers,
  Plus,
  ChevronDown,
  Play,
  Power,
  RefreshCw,
  FolderPlus,
  Search,
  AlertTriangle,
  ChevronsUpDown,
  Monitor,
  Zap,
} from 'lucide-react';
import type { AppSettings, StartupGroup, StartupItem } from '../types';
import Header from '../components/Header';
import StartupItemCard, { type BusyItemAction } from '../components/StartupItemCard';
import GroupFolderCard from '../components/GroupFolderCard';

type FilterPill = 'all' | 'groups' | 'apps' | 'folders';

interface DashboardProps {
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

export default function Dashboard({ settings, dataVersion }: DashboardProps) {
  const [items, setItems] = useState<StartupItem[]>([]);
  const [groups, setGroups] = useState<StartupGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterPill>('all');

  const [groupExpandOverrides, setGroupExpandOverrides] = useState<Record<string, boolean>>({});
  const [searchExpandOverrides, setSearchExpandOverrides] = useState<Record<string, boolean>>({});
  const [isUngroupedCollapsed, setIsUngroupedCollapsed] = useState(false);

  // Split "+ Add" menu & Search shortcut ref
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const addTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Execution states
  const [launchingAll, setLaunchingAll] = useState(false);
  const [closingAll, setClosingAll] = useState(false);
  const [launchingGroupId, setLaunchingGroupId] = useState<string | null>(null);
  const [killingGroupId, setKillingGroupId] = useState<string | null>(null);
  const [busyItems, setBusyItems] = useState<Record<string, BusyItemAction | null>>({});

  // Toast with proper timeout cleanup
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

  // Global keyboard shortcut: Ctrl+K or '/' focuses search bar
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isTyping && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Outside click and Escape handling for "+ Add" menu
  useEffect(() => {
    if (!addMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAddMenuOpen(false);
        addTriggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [addMenuOpen]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [startupItemsRes, appGroupsRes] = await Promise.all([
        window.launchflow.getStartupItems(),
        window.launchflow.getGroups(),
      ]);

      const itemsErr = extractError(startupItemsRes);
      const groupsErr = extractError(appGroupsRes);
      if (itemsErr || groupsErr) {
        const msg = itemsErr || groupsErr || 'Failed to load data';
        setLoadError(msg);
        showToast(msg, 'error');
      }

      if (Array.isArray(startupItemsRes)) setItems(startupItemsRes);
      if (Array.isArray(appGroupsRes)) setGroups(appGroupsRes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error loading dashboard';
      setLoadError(msg);
      showToast(`Failed to load dashboard data: ${msg}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, dataVersion]);

  const defaultCollapsed = settings?.collapseGroupsByDefault !== false;
  const compactMode = Boolean(settings?.compactMode);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  useEffect(() => {
    setSearchExpandOverrides({});
  }, [normalizedQuery]);

  const isGroupExpanded = useCallback(
    (groupId: string) => {
      if (isSearching) {
        return searchExpandOverrides[groupId] ?? true;
      }
      if (groupId in groupExpandOverrides) {
        return groupExpandOverrides[groupId];
      }
      return !defaultCollapsed;
    },
    [isSearching, searchExpandOverrides, groupExpandOverrides, defaultCollapsed]
  );

  const toggleGroupExpand = useCallback(
    (groupId: string) => {
      if (isSearching) {
        setSearchExpandOverrides((prev) => {
          const current = prev[groupId] ?? true;
          return { ...prev, [groupId]: !current };
        });
        return;
      }
      setGroupExpandOverrides((prev) => {
        const current = groupId in prev ? prev[groupId] : !defaultCollapsed;
        return { ...prev, [groupId]: !current };
      });
    },
    [isSearching, defaultCollapsed]
  );

  const anyGroupExpanded = useMemo(
    () => groups.some((g) => isGroupExpanded(g.id)),
    [groups, isGroupExpanded]
  );

  const handleToggleAllGroups = useCallback(() => {
    const nextState = !anyGroupExpanded;
    const overrides: Record<string, boolean> = {};
    for (const g of groups) {
      overrides[g.id] = nextState;
    }
    if (isSearching) {
      setSearchExpandOverrides(overrides);
    } else {
      setGroupExpandOverrides(overrides);
    }
  }, [anyGroupExpanded, groups, isSearching]);

  // Sub-window creators/editors (ONLY via openAddItemWindow / openGroupWindow)
  const handleOpenAddApp = useCallback(async () => {
    setAddMenuOpen(false);
    try {
      const res = await window.launchflow.openAddItemWindow('application');
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Add Application window', 'error');
    }
  }, [showToast]);

  const handleOpenAddFolder = useCallback(async () => {
    setAddMenuOpen(false);
    try {
      const res = await window.launchflow.openAddItemWindow('folder');
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Add Folder window', 'error');
    }
  }, [showToast]);

  const handleOpenCreateGroup = useCallback(async () => {
    setAddMenuOpen(false);
    try {
      const res = await window.launchflow.openGroupWindow();
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Create Group window', 'error');
    }
  }, [showToast]);

  const handleOpenEditGroup = useCallback(
    async (group: StartupGroup) => {
      try {
        const res = await window.launchflow.openGroupWindow(group.id);
        const err = extractError(res);
        if (err) showToast(err, 'error');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to open Edit Group window', 'error');
      }
    },
    [showToast]
  );

  // Item actions
  const setItemBusy = useCallback((id: string, action: BusyItemAction | null) => {
    setBusyItems((prev) => ({ ...prev, [id]: action }));
  }, []);

  const handleToggle = useCallback(
    async (id: string, enabled: boolean) => {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, enabled } : item)));
      try {
        const res = await window.launchflow.toggleStartupItem(id, enabled);
        if (Array.isArray(res)) {
          setItems(res);
        } else {
          const err = extractError(res);
          if (err) {
            setItems((prev) =>
              prev.map((item) => (item.id === id ? { ...item, enabled: !enabled } : item))
            );
            showToast(err, 'error');
          }
        }
      } catch (err) {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, enabled: !enabled } : item))
        );
        showToast(`Toggle failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const handleToggleGroupItem = useCallback(
    async (groupId: string, itemId: string, enabled: boolean) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, itemStates: { ...(g.itemStates || {}), [itemId]: enabled } }
            : g
        )
      );
      try {
        const res = await window.launchflow.toggleGroupItem(groupId, itemId, enabled);
        if (Array.isArray(res)) {
          setGroups(res);
        } else {
          const err = extractError(res);
          if (err) {
            setGroups((prev) =>
              prev.map((g) =>
                g.id === groupId
                  ? { ...g, itemStates: { ...(g.itemStates || {}), [itemId]: !enabled } }
                  : g
              )
            );
            showToast(err, 'error');
          }
        }
      } catch (err) {
        setGroups((prev) =>
          prev.map((g) =>
            g.id === groupId
              ? { ...g, itemStates: { ...(g.itemStates || {}), [itemId]: !enabled } }
              : g
          )
        );
        showToast(`Toggle failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const handleLaunchItem = useCallback(
    async (id: string) => {
      const item = items.find((i) => i.id === id);
      if (!item || busyItems[id]) return;
      setItemBusy(id, 'launch');
      try {
        showToast(`Launching “${item.name}”…`);
        const res = await window.launchflow.launchItem(id);
        if (res.success) {
          showToast(`Launched “${item.name}”`);
        } else {
          showToast(`Launch failed: ${res.error || 'Unknown error'}`, 'error');
        }
      } catch (err) {
        showToast(`Launch failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      } finally {
        setItemBusy(id, null);
      }
    },
    [items, busyItems, setItemBusy, showToast]
  );

  const handleKillItem = useCallback(
    async (item: StartupItem) => {
      if (busyItems[item.id]) return;
      setItemBusy(item.id, 'kill');
      try {
        const res = await window.launchflow.killItem(item.id);
        if (res.success) {
          showToast(`Force killed “${item.name}” and background processes`);
        } else {
          showToast(res.error || `Unable to kill “${item.name}”`, 'error');
        }
      } catch (err) {
        showToast(`Kill failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      } finally {
        setItemBusy(item.id, null);
      }
    },
    [busyItems, setItemBusy, showToast]
  );

  // Batch & Group actions
  const handleLaunchAll = async () => {
    try {
      setLaunchingAll(true);
      showToast('Launching all enabled startup items…');
      const res = await window.launchflow.launchAllEnabled();
      const err = extractError(res);
      if (err) {
        showToast(err, 'error');
      } else {
        showToast('Finished launching enabled startup items');
      }
    } catch (err) {
      showToast(`Launch All failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setLaunchingAll(false);
    }
  };

  const handleCloseAllRequest = async () => {
    const confirmed = await window.launchflow.openConfirmWindow({
      title: 'Close All Running Applications',
      message: 'Close all running startup applications configured in LaunchFlow?',
      confirmLabel: 'Close All',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    try {
      setClosingAll(true);
      showToast('Closing all running startup applications…');
      const res = await window.launchflow.closeAllRunning();
      const err = extractError(res);
      if (err) {
        showToast(err, 'error');
      } else if (res && 'closedCount' in res) {
        showToast(`Closed ${res.closedCount} running applications`);
      } else {
        showToast('Closed running applications');
      }
    } catch (err) {
      showToast(`Close All failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setClosingAll(false);
    }
  };

  const handleLaunchGroup = useCallback(
    async (group: StartupGroup) => {
      try {
        setLaunchingGroupId(group.id);
        showToast(`Launching group “${group.name}”…`);
        const res = await window.launchflow.launchGroup(group.id);
        const err = extractError(res);
        if (err) {
          showToast(err, 'error');
        } else if (res && typeof res === 'object' && 'success' in res && res.success === false) {
          showToast('Group launch failed', 'error');
        } else {
          showToast(`Finished launching “${group.name}”`);
        }
      } catch (err) {
        showToast(`Failed to launch group: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      } finally {
        setLaunchingGroupId(null);
      }
    },
    [showToast]
  );

  const handleKillGroup = useCallback(
    async (group: StartupGroup) => {
      try {
        setKillingGroupId(group.id);
        showToast(`Closing applications in “${group.name}”…`);
        const res = await window.launchflow.killGroup(group.id);
        if (res.success === false || res.error) {
          showToast(res.error || 'Failed to kill group processes', 'error');
        } else {
          showToast(`Closed applications in “${group.name}”`);
        }
      } catch (err) {
        showToast(`Kill group failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      } finally {
        setKillingGroupId(null);
      }
    },
    [showToast]
  );

  const handleToggleGroupStartup = useCallback(
    async (group: StartupGroup) => {
      const nextVal = !group.runAtStartup;
      try {
        const res = await window.launchflow.toggleGroupStartup(group.id, nextVal);
        if (Array.isArray(res)) {
          setGroups(res);
          showToast(
            nextVal
              ? `“${group.name}” will now launch on Windows Startup`
              : `Removed “${group.name}” from Windows Startup`
          );
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast(`Failed to update startup setting: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const handleCreateDesktopShortcut = useCallback(
    async (group: StartupGroup) => {
      try {
        showToast(`Creating desktop shortcut for “${group.name}”…`);
        const res = await window.launchflow.createGroupDesktopShortcut(group.id);
        if (res && res.success) {
          showToast(`Created Desktop shortcut for “${group.name}”!`);
        } else {
          showToast(res?.error || 'Failed to create shortcut on Desktop', 'error');
        }
      } catch (err) {
        showToast(`Shortcut creation failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const itemById = useMemo(() => {
    const map = new Map<string, StartupItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const matchesSearch = useCallback(
    (item: StartupItem) => {
      if (!normalizedQuery) return true;
      return item.name.toLowerCase().includes(normalizedQuery);
    },
    [normalizedQuery]
  );

  const groupedItemIds = useMemo(() => {
    const ids = new Set<string>();
    for (const group of groups) {
      for (const id of group.itemIds) {
        ids.add(id);
      }
    }
    return ids;
  }, [groups]);

  const ungroupedItems = useMemo(
    () => items.filter((item) => !groupedItemIds.has(item.id) && matchesSearch(item)),
    [items, groupedItemIds, matchesSearch]
  );

  const visibleGroups = useMemo(() => {
    return groups
      .map((group) => {
        const allGroupItems = group.itemIds
          .map((id) => itemById.get(id))
          .filter((item): item is StartupItem => item !== undefined);

        const groupNameMatches =
          !normalizedQuery ||
          group.name.toLowerCase().includes(normalizedQuery) ||
          (group.description?.toLowerCase().includes(normalizedQuery) ?? false);

        const matchingItems = allGroupItems.filter(matchesSearch);

        if (normalizedQuery && !groupNameMatches && matchingItems.length === 0) {
          return null;
        }

        return {
          group,
          items: normalizedQuery
            ? matchingItems.length > 0
              ? matchingItems
              : allGroupItems
            : allGroupItems,
        };
      })
      .filter((entry): entry is { group: StartupGroup; items: StartupItem[] } => entry !== null);
  }, [groups, itemById, normalizedQuery, matchesSearch]);

  const allApplications = useMemo(
    () => items.filter((item) => item.type === 'application' && matchesSearch(item)),
    [items, matchesSearch]
  );

  const allFolders = useMemo(
    () => items.filter((item) => item.type === 'folder' && matchesSearch(item)),
    [items, matchesSearch]
  );

  // Telemetry counts
  const totalItems = items.length;
  const enabledItems = useMemo(() => items.filter((i) => i.enabled).length, [items]);
  const appCount = useMemo(() => items.filter((i) => i.type === 'application').length, [items]);
  const folderCount = totalItems - appCount;
  const groupCount = groups.length;

  const totalUngroupedCount = useMemo(
    () => items.filter((item) => !groupedItemIds.has(item.id)).length,
    [items, groupedItemIds]
  );

  const filterPills: { id: FilterPill; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: groups.length + totalUngroupedCount },
    { id: 'groups', label: 'Groups', count: groupCount },
    { id: 'apps', label: 'Apps', count: appCount },
    { id: 'folders', label: 'Folders', count: folderCount },
  ];

  const telemetrySubtitle = `${enabledItems}/${totalItems} enabled · ${appCount} apps · ${folderCount} folders · ${groupCount} groups`;

  return (
    <div className="w-full p-6 space-y-5 animate-fade-in">
      {/* Live Toast */}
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

      {/* Command Center Header with Inline Telemetry */}
      <Header
        title="Command Center"
        subtitle={telemetrySubtitle}
        actions={
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            {/* "+ Add" Split Dropdown */}
            <div ref={addMenuRef} className="relative">
              <button
                ref={addTriggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={addMenuOpen}
                onClick={() => setAddMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setAddMenuOpen(true);
                    window.requestAnimationFrame(() => {
                      addMenuRef.current
                        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
                        ?.focus();
                    });
                  }
                }}
                className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors duration-150 whitespace-nowrap"
              >
                <Plus size={15} aria-hidden="true" />
                <span>Add</span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${addMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {addMenuOpen && (
                <div
                  role="menu"
                  aria-label="Create new startup item or group"
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
                    e.preventDefault();
                    const menuItems = Array.from(
                      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
                    );
                    if (menuItems.length === 0) return;
                    const idx = menuItems.indexOf(document.activeElement as HTMLButtonElement);
                    const nextIdx =
                      e.key === 'ArrowDown'
                        ? (idx + 1) % menuItems.length
                        : (idx - 1 + menuItems.length) % menuItems.length;
                    menuItems[nextIdx].focus();
                  }}
                  className="glass-surface absolute right-0 mt-2 w-48 border border-border-strong rounded-xl p-1.5 z-40 animate-slide-in"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenAddApp}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-3 transition-colors duration-150 text-left"
                  >
                    <AppWindow size={14} className="text-accent-primary shrink-0" aria-hidden="true" />
                    <span>Add Application</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenAddFolder}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-3 transition-colors duration-150 text-left"
                  >
                    <FolderPlus size={14} className="text-success shrink-0" aria-hidden="true" />
                    <span>Add Folder</span>
                  </button>
                  <div className="my-1 h-px bg-border-light" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenCreateGroup}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-3 transition-colors duration-150 text-left"
                  >
                    <Layers size={14} className="text-accent-secondary shrink-0" aria-hidden="true" />
                    <span>Add Group</span>
                  </button>
                </div>
              )}
            </div>

            {/* Batch Controls */}
            <button
              type="button"
              onClick={handleLaunchAll}
              disabled={launchingAll || enabledItems === 0}
              aria-label="Launch all enabled startup items"
              title="Launch all enabled startup items"
              className="flex items-center gap-1.5 h-9 px-3 text-[13px] font-semibold text-success bg-success/10 hover:bg-success/20 border border-success/25 rounded-lg transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play size={14} className={launchingAll ? 'animate-pulse' : ''} aria-hidden="true" />
              <span className="hidden lg:inline">{launchingAll ? 'Launching…' : 'Launch All'}</span>
            </button>

            <button
              type="button"
              onClick={handleCloseAllRequest}
              disabled={closingAll}
              aria-label="Close all running startup applications"
              title="Close all running applications"
              className="flex items-center gap-1.5 h-9 px-3 text-[13px] font-semibold text-danger bg-danger/10 hover:bg-danger/20 border border-danger/25 rounded-lg transition-colors duration-150 disabled:opacity-40 whitespace-nowrap"
            >
              <Power size={14} className={closingAll ? 'animate-pulse' : ''} aria-hidden="true" />
              <span className="hidden lg:inline">{closingAll ? 'Closing…' : 'Close All'}</span>
            </button>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              aria-label="Refresh startup items"
              title="Refresh status"
              className="inline-flex items-center justify-center w-9 h-9 text-text-muted hover:text-text-primary bg-surface-2 hover:bg-surface-3 border border-border rounded-lg transition-colors duration-150"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            </button>
          </div>
        }
      />

      {/* Error Banner */}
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

      {/* Command Search + Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-surface-1 border border-border rounded-xl p-2.5">
        <div
          role="tablist"
          aria-label="Filter dashboard view"
          className="inline-flex items-center gap-1.5 overflow-x-auto"
        >
          {filterPills.map((pill) => {
            const active = activeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(pill.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-accent-soft text-accent-primary'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/60'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-accent-primary' : 'text-text-muted'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-1 lg:max-w-sm justify-end min-w-0">
          {(activeFilter === 'all' || activeFilter === 'groups') && visibleGroups.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllGroups}
              title={anyGroupExpanded ? 'Collapse all group folders' : 'Expand all group folders'}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary bg-surface-2 border border-border transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronsUpDown size={14} aria-hidden="true" />
              <span className="hidden sm:inline">
                {anyGroupExpanded ? 'Collapse All' : 'Expand All'}
              </span>
            </button>
          )}

          <div className="relative flex-1 min-w-[160px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="dashboard-search" className="sr-only">
              Search startup items and groups
            </label>
            <input
              ref={searchInputRef}
              id="dashboard-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter items… (Ctrl+K)"
              className="w-full h-8 bg-surface-input border border-border rounded-lg pl-9 pr-3 text-[13px] text-text-primary placeholder:text-text-muted focus:border-accent-primary"
            />
          </div>
        </div>
      </div>

      {/* Quick Launch & Desktop Workspace Section */}
      {groups.length > 0 && (
        <section
          aria-label="Quick launch workspace bar"
          className="bg-surface-1 border border-border rounded-xl p-3 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5 pb-2 border-b border-border/50">
            <div className="flex items-center gap-2">
              <Zap size={15} className="text-accent-primary" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-text-primary tracking-wide uppercase">
                Quick Workspaces & Desktop Launch
              </h3>
            </div>
            <span className="text-[11px] text-text-muted">
              Click “+ Desktop” on any group to create a desktop launcher icon
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5">
            {groups.map((group) => {
              const groupColor = group.color || 'var(--accent-primary)';
              const groupItems = items.filter((item) => group.itemIds.includes(item.id));
              const activeCount = groupItems.filter((item) => {
                if (group.itemStates && item.id in group.itemStates) {
                  return group.itemStates[item.id];
                }
                return item.enabled;
              }).length;

              return (
                <div
                  key={group.id}
                  className="flex items-center gap-2 px-3 py-2 bg-surface-2 hover:bg-surface-3/80 border border-border rounded-lg shrink-0 transition-colors"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: groupColor }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-text-primary whitespace-nowrap">
                    {group.name}
                  </span>
                  <span className="font-mono text-[10px] text-text-muted px-1.5 py-0.2 bg-surface-3 rounded border border-border">
                    {activeCount}/{groupItems.length}
                  </span>

                  {/* Quick launch */}
                  <button
                    type="button"
                    onClick={() => handleLaunchGroup(group)}
                    disabled={launchingGroupId === group.id || activeCount === 0}
                    title={activeCount === 0 ? 'No enabled items' : `Launch ${group.name}`}
                    className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded transition-colors disabled:opacity-40"
                  >
                    {launchingGroupId === group.id ? (
                      <RefreshCw size={11} className="animate-spin" />
                    ) : (
                      <Play size={10} />
                    )}
                    <span>Run</span>
                  </button>

                  {/* Create Desktop Icon */}
                  <button
                    type="button"
                    onClick={() => handleCreateDesktopShortcut(group)}
                    title={`Create desktop shortcut for ${group.name}`}
                    className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium text-text-secondary hover:text-text-primary bg-surface-1 hover:bg-surface-3 border border-border rounded transition-colors"
                  >
                    <Monitor size={11} />
                    <span>+ Desktop</span>
                  </button>

                  {/* Toggle Windows Startup */}
                  <button
                    type="button"
                    onClick={() => handleToggleGroupStartup(group)}
                    title={
                      group.runAtStartup
                        ? `${group.name} runs on Windows startup (Click to turn off)`
                        : `Run ${group.name} on Windows startup (Click to turn on)`
                    }
                    className={`inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border transition-colors ${
                      group.runAtStartup
                        ? 'bg-success/20 text-success border-success/40 hover:bg-success/30 font-semibold'
                        : 'bg-surface-1 text-text-muted hover:text-text-primary border-border hover:bg-surface-3'
                    }`}
                  >
                    <Zap size={10} className={group.runAtStartup ? 'text-success fill-success/30' : ''} />
                    <span>{group.runAtStartup ? 'On Startup' : 'Startup'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Content */}
      {loading && items.length === 0 && groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl">
          <RefreshCw size={22} className="animate-spin text-accent-primary mb-3" aria-hidden="true" />
          <p className="text-sm text-text-secondary">Loading startup configuration…</p>
        </div>
      ) : activeFilter === 'all' ? (
        items.length === 0 && groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
            <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
              <Package size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary mb-1">
              No startup items or groups yet
            </h3>
            <p className="text-xs text-text-muted max-w-md mb-5">
              Add applications or folders and organize them into groups to launch or close workspaces in one click.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenAddApp}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Application</span>
              </button>
              <button
                type="button"
                onClick={handleOpenCreateGroup}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-text-primary bg-surface-3 border border-border rounded-lg transition-colors"
              >
                <Layers size={14} aria-hidden="true" />
                <span>Add Group</span>
              </button>
            </div>
          </div>
        ) : visibleGroups.length === 0 && ungroupedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-10 bg-surface-2 border border-border rounded-xl text-center">
            <p className="text-sm font-medium text-text-primary mb-1">No matches found</p>
            <p className="text-xs text-text-muted mb-4">
              No groups or items matched “{searchQuery}”.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-3 py-1.5 text-xs font-medium text-accent-primary bg-accent-soft rounded-lg hover:bg-accent-soft-hover transition-colors"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleGroups.map(({ group, items: groupItems }) => (
              <GroupFolderCard
                key={group.id}
                group={group}
                items={groupItems}
                isExpanded={isGroupExpanded(group.id)}
                compactMode={compactMode}
                showManageActions={false}
                isLaunching={launchingGroupId === group.id}
                isKilling={killingGroupId === group.id}
                busyItems={busyItems}
                onToggleExpand={toggleGroupExpand}
                onLaunchGroup={handleLaunchGroup}
                onKillGroup={handleKillGroup}
                onToggleStartup={handleToggleGroupStartup}
                onCreateDesktopShortcut={handleCreateDesktopShortcut}
                onToggleGroupItem={handleToggleGroupItem}
                onLaunchItem={handleLaunchItem}
                onKillItem={handleKillItem}
                onEmptyAction={handleOpenEditGroup}
              />
            ))}

            {ungroupedItems.length > 0 && (
              <section
                aria-label="Standalone startup items"
                className="bg-surface-2 border border-border rounded-xl shadow-card overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setIsUngroupedCollapsed((prev) => !prev)}
                  aria-expanded={!isUngroupedCollapsed || isSearching}
                  className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-surface-3/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Package size={17} className="text-text-muted shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-text-primary">
                      {groups.length > 0 ? 'Ungrouped Items' : 'Startup Items'}
                    </h3>
                    <span className="font-mono text-xs text-text-muted tabular-nums">
                      ({ungroupedItems.length})
                    </span>
                  </div>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`text-text-muted transition-transform duration-200 ${
                      isUngroupedCollapsed && !isSearching ? '-rotate-90' : 'rotate-0'
                    }`}
                  />
                </button>

                {(!isUngroupedCollapsed || isSearching) && (
                  <div className="divide-y divide-border-light border-t border-border-light">
                    {ungroupedItems.map((item) => (
                      <StartupItemCard
                        key={item.id}
                        item={item}
                        variant="row"
                        compactMode={compactMode}
                        busyAction={busyItems[item.id] ?? null}
                        onToggle={handleToggle}
                        onLaunch={handleLaunchItem}
                        onKill={handleKillItem}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )
      ) : activeFilter === 'groups' ? (
        visibleGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
            <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
              <Layers size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary mb-1">
              {normalizedQuery ? 'No matching groups' : 'No groups created yet'}
            </h3>
            <p className="text-xs text-text-muted max-w-md mb-5">
              {normalizedQuery
                ? `No groups matched “${searchQuery}”.`
                : 'Bundle applications and folders into a folder group to launch or close them together.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={handleOpenCreateGroup}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Group</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleGroups.map(({ group, items: groupItems }) => (
              <GroupFolderCard
                key={group.id}
                group={group}
                items={groupItems}
                isExpanded={isGroupExpanded(group.id)}
                compactMode={compactMode}
                showManageActions={false}
                isLaunching={launchingGroupId === group.id}
                isKilling={killingGroupId === group.id}
                busyItems={busyItems}
                onToggleExpand={toggleGroupExpand}
                onLaunchGroup={handleLaunchGroup}
                onKillGroup={handleKillGroup}
                onToggleStartup={handleToggleGroupStartup}
                onCreateDesktopShortcut={handleCreateDesktopShortcut}
                onToggleGroupItem={handleToggleGroupItem}
                onLaunchItem={handleLaunchItem}
                onKillItem={handleKillItem}
                onEmptyAction={handleOpenEditGroup}
              />
            ))}
          </div>
        )
      ) : activeFilter === 'apps' ? (
        allApplications.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
            <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
              <AppWindow size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-text-primary mb-1">
              {normalizedQuery ? 'No matching applications' : 'No applications configured'}
            </h3>
            <p className="text-xs text-text-muted max-w-md mb-5">
              {normalizedQuery
                ? `No applications matched “${searchQuery}”.`
                : 'Add executables or shortcuts to launch automatically or on demand.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={handleOpenAddApp}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add Application</span>
              </button>
            )}
          </div>
        ) : (
          <div className="bg-surface-2 border border-border rounded-xl shadow-card divide-y divide-border-light overflow-hidden">
            {allApplications.map((item) => (
              <StartupItemCard
                key={item.id}
                item={item}
                variant="row"
                compactMode={compactMode}
                busyAction={busyItems[item.id] ?? null}
                onToggle={handleToggle}
                onLaunch={handleLaunchItem}
                onKill={handleKillItem}
              />
            ))}
          </div>
        )
      ) : allFolders.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
          <div className="w-11 h-11 rounded-xl bg-success/10 text-success flex items-center justify-center mb-3">
            <FolderOpen size={22} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary mb-1">
            {normalizedQuery ? 'No matching folders' : 'No folders configured'}
          </h3>
          <p className="text-xs text-text-muted max-w-md mb-5">
            {normalizedQuery
              ? `No folders matched “${searchQuery}”.`
              : 'Add folders like OneDrive or project workspaces to open them automatically in File Explorer.'}
          </p>
          {!normalizedQuery && (
            <button
              type="button"
              onClick={handleOpenAddFolder}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
            >
              <FolderPlus size={14} aria-hidden="true" />
              <span>Add Folder</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-surface-2 border border-border rounded-xl shadow-card divide-y divide-border-light overflow-hidden">
          {allFolders.map((item) => (
            <StartupItemCard
              key={item.id}
              item={item}
              variant="row"
              compactMode={compactMode}
              busyAction={busyItems[item.id] ?? null}
              onToggle={handleToggle}
              onLaunch={handleLaunchItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}
