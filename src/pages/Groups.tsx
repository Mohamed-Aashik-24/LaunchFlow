import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Layers,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Search,
  AppWindow,
  FolderOpen,
  Check,
  AlertTriangle,
  ListChecks,
} from 'lucide-react';
import type { AppSettings, StartupGroup, StartupItem } from '../types';
import Header from '../components/Header';
import GroupFolderCard from '../components/GroupFolderCard';

interface GroupsProps {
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

export default function Groups({ settings, dataVersion }: GroupsProps) {
  const [groups, setGroups] = useState<StartupGroup[]>([]);
  const [items, setItems] = useState<StartupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected group for Quick-Assign panel
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [assignSearch, setAssignSearch] = useState('');

  // Collapse overrides
  const [groupExpandOverrides, setGroupExpandOverrides] = useState<Record<string, boolean>>({});
  const [searchExpandOverrides, setSearchExpandOverrides] = useState<Record<string, boolean>>({});

  // Toast with cleanup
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
      const [fetchedGroups, fetchedItems] = await Promise.all([
        window.launchflow.getGroups(),
        window.launchflow.getStartupItems(),
      ]);

      const grpErr = extractError(fetchedGroups);
      const itemErr = extractError(fetchedItems);
      if (grpErr || itemErr) {
        const msg = grpErr || itemErr || 'Failed to load groups';
        setLoadError(msg);
        showToast(msg, 'error');
      }

      if (Array.isArray(fetchedGroups)) {
        setGroups(fetchedGroups);
        setSelectedGroupId((prev) =>
          prev && fetchedGroups.some((g) => g.id === prev)
            ? prev
            : fetchedGroups[0]?.id ?? null
        );
      }
      if (Array.isArray(fetchedItems)) setItems(fetchedItems);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setLoadError(msg);
      showToast(`Failed to load groups: ${msg}`, 'error');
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
      setSelectedGroupId(groupId);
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

  const handleCreateGroup = useCallback(async () => {
    try {
      const res = await window.launchflow.openGroupWindow();
      const err = extractError(res);
      if (err) showToast(err, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open Create Group window', 'error');
    }
  }, [showToast]);

  const handleEditGroup = useCallback(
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

  const handleEditItem = useCallback(
    async (item: StartupItem) => {
      try {
        const res = await window.launchflow.openAddItemWindow(item.type, item.id);
        const err = extractError(res);
        if (err) showToast(err, 'error');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to open Edit Item window', 'error');
      }
    },
    [showToast]
  );

  const handleDeleteGroupRequest = useCallback(
    async (group: StartupGroup) => {
      const confirmed = await window.launchflow.openConfirmWindow({
        title: 'Delete Group',
        message: `Delete the group “${group.name}”? Your applications and folders will remain intact.`,
        confirmLabel: 'Delete Group',
        confirmVariant: 'danger',
      });
      if (!confirmed) return;
      try {
        const res = await window.launchflow.removeGroup(group.id);
        if (Array.isArray(res)) {
          setGroups(res);
          if (selectedGroupId === group.id) {
            setSelectedGroupId(res[0]?.id ?? null);
          }
          showToast(`Deleted group “${group.name}”`);
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast(`Failed to delete group: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [selectedGroupId, showToast]
  );

  const handleRemoveFromGroup = useCallback(
    async (group: StartupGroup, item: StartupItem) => {
      try {
        const res = await window.launchflow.removeItemFromGroup(group.id, item.id);
        if (Array.isArray(res)) {
          setGroups(res);
          showToast(`Removed “${item.name}” from “${group.name}”`);
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast(`Failed to remove from group: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      }
    },
    [showToast]
  );

  const handleToggleMembership = useCallback(
    async (group: StartupGroup, itemId: string) => {
      const exists = group.itemIds.includes(itemId);
      try {
        const res = exists
          ? await window.launchflow.removeItemFromGroup(group.id, itemId)
          : await window.launchflow.addItemToGroup(group.id, itemId);
        if (Array.isArray(res)) {
          setGroups(res);
        } else {
          const err = extractError(res);
          if (err) showToast(err, 'error');
        }
      } catch (err) {
        showToast(`Failed to update membership: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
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

  const countValidGroupItems = useCallback(
    (group: StartupGroup) => group.itemIds.filter((id) => itemById.has(id)).length,
    [itemById]
  );

  const visibleGroupEntries = useMemo(() => {
    return groups
      .map((group) => {
        const allGroupItems = group.itemIds
          .map((id) => itemById.get(id))
          .filter((item): item is StartupItem => item !== undefined);

        if (!normalizedQuery) {
          return { group, items: allGroupItems };
        }

        const groupMatches =
          group.name.toLowerCase().includes(normalizedQuery) ||
          (group.description?.toLowerCase().includes(normalizedQuery) ?? false);
        const matchingItems = allGroupItems.filter(
          (item) =>
            item.name.toLowerCase().includes(normalizedQuery) ||
            item.path.toLowerCase().includes(normalizedQuery)
        );

        if (!groupMatches && matchingItems.length === 0) {
          return null;
        }

        return {
          group,
          items: matchingItems.length > 0 ? matchingItems : allGroupItems,
        };
      })
      .filter((entry): entry is { group: StartupGroup; items: StartupItem[] } => entry !== null);
  }, [groups, itemById, normalizedQuery]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null,
    [groups, selectedGroupId]
  );

  const sortedQuickAssignItems = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    const filtered = !q
      ? items
      : items.filter(
          (item) => item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)
        );

    if (!activeGroup) return filtered;
    const memberSet = new Set(activeGroup.itemIds);
    return [...filtered].sort((a, b) => {
      const aSelected = memberSet.has(a.id) ? 1 : 0;
      const bSelected = memberSet.has(b.id) ? 1 : 0;
      return bSelected - aSelected;
    });
  }, [items, assignSearch, activeGroup]);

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

      {/* Header */}
      <Header
        title="Groups"
        subtitle={`${groups.length} ${groups.length === 1 ? 'group' : 'groups'} · Organize apps & folders (launch from Dashboard)`}
        actions={
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={handleCreateGroup}
              className="flex items-center gap-1.5 h-9 px-3.5 text-[13px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors duration-150 whitespace-nowrap"
            >
              <Plus size={15} aria-hidden="true" />
              <span>New Group</span>
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              aria-label="Refresh groups"
              title="Refresh groups"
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

      {loading && groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl">
          <RefreshCw size={22} className="animate-spin text-accent-primary mb-3" aria-hidden="true" />
          <p className="text-sm text-text-secondary">Loading groups…</p>
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-xl text-center">
          <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
            <Layers size={22} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary mb-1">No groups created yet</h3>
          <p className="text-xs text-text-muted max-w-md mb-5">
            Create groups like “Work Stack” or “Productivity” to bundle apps and folders together.
          </p>
          <button
            type="button"
            onClick={handleCreateGroup}
            className="flex items-center gap-1.5 h-9 px-4 text-[13px] font-semibold text-white bg-accent-primary hover:bg-accent-hover rounded-lg shadow-glow transition-colors"
          >
            <Plus size={15} aria-hidden="true" />
            <span>Create First Group</span>
          </button>
        </div>
      ) : (
        /* Dynamic Full-Width Split Workbench */
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(290px,0.85fr)] gap-5 items-start">
          {/* Left: Group Folders Column */}
          <div className="space-y-3 min-w-0">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="groups-search" className="sr-only">
                Search groups
              </label>
              <input
                id="groups-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter groups or items…"
                className="w-full h-9 bg-surface-2 border border-border rounded-xl pl-9 pr-3.5 text-[13px] text-text-primary placeholder:text-text-muted focus:border-accent-primary"
              />
            </div>

            {visibleGroupEntries.length === 0 ? (
              <div className="p-8 text-center bg-surface-2 border border-border rounded-xl">
                <p className="text-xs text-text-muted">No groups or items matched “{searchQuery}”.</p>
              </div>
            ) : (
              visibleGroupEntries.map(({ group, items: groupItems }) => (
                <GroupFolderCard
                  key={group.id}
                  group={group}
                  items={groupItems}
                  isExpanded={isGroupExpanded(group.id)}
                  isSelected={activeGroup?.id === group.id}
                  compactMode={compactMode}
                  showExecutionActions={false}
                  onToggleExpand={toggleGroupExpand}
                  onEditGroup={handleEditGroup}
                  onDeleteGroup={handleDeleteGroupRequest}
                  onEditItem={handleEditItem}
                  onRemoveFromGroup={handleRemoveFromGroup}
                  onEmptyAction={(targetGroup) => {
                    setSelectedGroupId(targetGroup.id);
                  }}
                />
              ))
            )}
          </div>

          {/* Right: Persistent Quick-Assign Inspector Rail (Selected group items pinned to top) */}
          {activeGroup && (
            <aside
              aria-label="Quick-Assign Item Library"
              className="lg:sticky lg:top-6 bg-surface-2 border border-border rounded-xl p-4 shadow-card space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border-light">
                <div className="flex items-center gap-2 min-w-0">
                  <ListChecks size={16} className="text-accent-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-semibold text-text-primary truncate">
                      Quick Assign
                    </h2>
                    <p className="text-xs text-text-muted truncate">
                      Add or remove items from group
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-surface-3 text-text-secondary border border-border tabular-nums shrink-0">
                  {countValidGroupItems(activeGroup)}
                </span>
              </div>

              <div>
                <label htmlFor="assign-target-group" className="block text-xs font-medium text-text-secondary mb-1.5">
                  Target Group
                </label>
                <select
                  id="assign-target-group"
                  value={activeGroup.id}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="w-full h-9 bg-surface-input border border-border rounded-lg px-3 text-xs font-medium text-text-primary cursor-pointer"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({countValidGroupItems(g)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor={`quick-assign-${activeGroup.id}`} className="sr-only">
                  Filter startup items to assign
                </label>
                <input
                  id={`quick-assign-${activeGroup.id}`}
                  type="search"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search apps & folders…"
                  className="w-full h-8 bg-surface-input border border-border rounded-lg pl-9 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
                />
              </div>

              {sortedQuickAssignItems.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-6">
                  {items.length === 0
                    ? 'No startup items available yet.'
                    : `No items matched “${assignSearch}”.`}
                </p>
              ) : (
                <div className="max-h-72 lg:max-h-[calc(100vh-280px)] overflow-y-auto divide-y divide-border-light border border-border-light rounded-lg bg-surface-1/60">
                  {sortedQuickAssignItems.map((item) => {
                    const isMember = activeGroup.itemIds.includes(item.id);
                    const isApp = item.type === 'application';
                    const ItemIcon = isApp ? AppWindow : FolderOpen;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleToggleMembership(activeGroup, item.id)}
                        aria-pressed={isMember}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors duration-150 ${
                          isMember ? 'bg-accent-soft text-text-primary' : 'hover:bg-surface-3/60 text-text-secondary'
                        }`}
                      >
                        <ItemIcon
                          size={16}
                          className={isApp ? 'text-accent-primary shrink-0' : 'text-success shrink-0'}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 text-[13px] font-medium text-text-primary truncate">
                          {item.name}
                        </span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            isMember
                              ? 'bg-accent-primary border-accent-primary text-white'
                              : 'border-border-strong text-transparent'
                          }`}
                        >
                          <Check size={11} aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
