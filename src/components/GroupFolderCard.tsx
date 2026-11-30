import { useEffect, useRef, type ReactNode } from 'react';
import {
  Folder,
  FolderOpen,
  ChevronRight,
  Play,
  Power,
  Pencil,
  Trash2,
  Plus,
  RefreshCw,
  Monitor,
  Zap,
} from 'lucide-react';
import type { StartupGroup, StartupItem } from '../types';
import StartupItemCard, { type BusyItemAction } from './StartupItemCard';

interface GroupFolderCardProps {
  group: StartupGroup;
  items: StartupItem[];
  isExpanded: boolean;
  isSelected?: boolean;
  compactMode?: boolean;
  showExecutionActions?: boolean;
  showManageActions?: boolean;
  isLaunching?: boolean;
  isKilling?: boolean;
  busyItems?: Record<string, BusyItemAction | null>;
  onToggleExpand: (groupId: string) => void;
  onLaunchGroup?: (group: StartupGroup) => void;
  onKillGroup?: (group: StartupGroup) => void;
  onEditGroup?: (group: StartupGroup) => void;
  onDeleteGroup?: (group: StartupGroup) => void;
  onToggleItem?: (id: string, enabled: boolean) => void;
  onToggleGroupItem?: (groupId: string, itemId: string, enabled: boolean) => void;
  onEditItem?: (item: StartupItem) => void;
  onRemoveItem?: (item: StartupItem) => void;
  onRemoveFromGroup?: (group: StartupGroup, item: StartupItem) => void;
  onLaunchItem?: (id: string) => void;
  onMinimizeItem?: (item: StartupItem) => void;
  onCloseItem?: (item: StartupItem) => void;
  onKillItem?: (item: StartupItem) => void;
  onToggleStartup?: (group: StartupGroup) => void;
  onCreateDesktopShortcut?: (group: StartupGroup) => void;
  quickAddSlot?: ReactNode;
  onQuickAddClick?: (group: StartupGroup) => void;
  emptyActionLabel?: string;
  onEmptyAction?: (group: StartupGroup) => void;
}

function isItemEnabledInGroup(group: StartupGroup, item: StartupItem): boolean {
  if (group.itemStates && item.id in group.itemStates) {
    return group.itemStates[item.id];
  }
  return item.enabled;
}

export default function GroupFolderCard({
  group,
  items,
  isExpanded,
  isSelected = false,
  compactMode = false,
  showExecutionActions = true,
  showManageActions = true,
  isLaunching = false,
  isKilling = false,
  busyItems = {},
  onToggleExpand,
  onLaunchGroup,
  onKillGroup,
  onEditGroup,
  onDeleteGroup,
  onToggleItem,
  onToggleGroupItem,
  onEditItem,
  onRemoveItem,
  onRemoveFromGroup,
  onLaunchItem,
  onMinimizeItem,
  onCloseItem,
  onKillItem,
  onToggleStartup,
  onCreateDesktopShortcut,
  quickAddSlot,
  onQuickAddClick,
  emptyActionLabel = 'Add items to this workspace',
  onEmptyAction,
}: GroupFolderCardProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const groupColor = group.color || 'var(--accent-primary)';
  const enabledCount = items.filter((item) => isItemEnabledInGroup(group, item)).length;

  useEffect(() => {
    const el = contentRef.current;
    if (el) {
      el.inert = !isExpanded;
    }
  }, [isExpanded]);

  return (
    <section
      aria-label={`${group.name} workspace folder`}
      className={`relative bg-surface-2 border rounded-xl shadow-card overflow-visible transition-[border-color] duration-150 ${
        isSelected
          ? 'border-accent-border'
          : isExpanded
          ? 'border-border-strong'
          : 'border-border hover:border-border-strong'
      }`}
    >
      {/* Colored Folder Spine */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 bottom-0 w-[3px] ${
          isExpanded ? 'rounded-tl-xl rounded-bl-xl' : 'rounded-l-xl'
        }`}
        style={{ backgroundColor: groupColor }}
      />

      {/* Folder Drawer Header */}
      <div
        className={`flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3.5 gap-y-2 pl-5 pr-4 ${
          compactMode ? 'py-3' : 'py-3.5'
        }`}
      >
        {/* Expand/Collapse Button */}
        <button
          type="button"
          onClick={() => onToggleExpand(group.id)}
          aria-expanded={isExpanded}
          aria-controls={`group-folder-content-${group.id}`}
          className="flex items-center gap-3 min-w-[220px] flex-1 text-left rounded-lg py-0.5 pr-1 group/folder"
        >
          <ChevronRight
            size={17}
            aria-hidden="true"
            className={`text-text-muted shrink-0 transition-transform duration-200 ${
              isExpanded ? 'rotate-90 text-text-primary' : 'rotate-0'
            }`}
          />

          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover/folder:scale-105"
            style={{
              backgroundColor: `color-mix(in srgb, ${groupColor} 15%, transparent)`,
              color: groupColor,
            }}
          >
            {isExpanded ? (
              <FolderOpen size={19} aria-hidden="true" />
            ) : (
              <Folder size={19} aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
              <h3 className="text-sm font-semibold text-text-primary truncate max-w-full">
                {group.name}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-xs text-text-secondary tabular-nums whitespace-nowrap">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
                {enabledCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-success/10 text-success tabular-nums whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                    {enabledCount} active
                  </span>
                )}
              </div>
            </div>
            {group.description && (
              <p className="text-[13px] text-text-muted mt-0.5 truncate" title={group.description}>
                {group.description}
              </p>
            )}
          </div>
        </button>

        {/* Folder Actions */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {quickAddSlot ? (
            quickAddSlot
          ) : onQuickAddClick ? (
            <button
              type="button"
              onClick={() => onQuickAddClick(group)}
              aria-label={`Assign items to ${group.name}`}
              title={`Manage items in ${group.name}`}
              className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors duration-150 ${
                isSelected
                  ? 'bg-accent-soft text-accent-primary border-accent-border'
                  : 'text-text-secondary hover:text-text-primary bg-surface-3 border-border'
              }`}
            >
              <Plus size={14} aria-hidden="true" />
              <span className="hidden xl:inline">Assign</span>
            </button>
          ) : null}

          {/* Startup and Desktop Quick Controls */}
          {onToggleStartup && (
            <button
              type="button"
              onClick={() => onToggleStartup(group)}
              aria-label={group.runAtStartup ? `Disable startup for ${group.name}` : `Enable startup for ${group.name}`}
              title={
                group.runAtStartup
                  ? `Runs on Windows Startup (Click to disable)`
                  : `Launch on Windows Startup (Click to enable)`
              }
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors duration-150 ${
                group.runAtStartup
                  ? 'bg-success/15 text-success border-success/30 hover:bg-success/25'
                  : 'bg-surface-2 text-text-muted hover:text-text-primary border-border hover:bg-surface-3'
              }`}
            >
              <Zap size={13} className={group.runAtStartup ? 'text-success fill-success/20' : ''} aria-hidden="true" />
              <span className="hidden md:inline">{group.runAtStartup ? 'On Startup' : 'Startup'}</span>
            </button>
          )}

          {onCreateDesktopShortcut && (
            <button
              type="button"
              onClick={() => onCreateDesktopShortcut(group)}
              aria-label={`Create desktop shortcut for ${group.name}`}
              title={`Create Desktop Shortcut to quick-launch ${group.name}`}
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border transition-colors duration-150"
            >
              <Monitor size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Desktop</span>
            </button>
          )}

          {showExecutionActions && onLaunchGroup && (
            <button
              type="button"
              onClick={() => onLaunchGroup(group)}
              disabled={isLaunching || enabledCount === 0}
              aria-label={`Launch group ${group.name}`}
              title={
                enabledCount === 0
                  ? 'Enable at least one item to launch this group'
                  : `Launch all enabled items in ${group.name}`
              }
              className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-colors duration-150 ${
                enabledCount === 0
                  ? 'bg-surface-3 text-text-muted cursor-not-allowed border border-border'
                  : 'bg-accent-primary text-white hover:bg-accent-hover shadow-glow'
              }`}
            >
              {isLaunching ? (
                <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Play size={13} aria-hidden="true" />
              )}
              <span>Launch</span>
            </button>
          )}

          {showExecutionActions && onKillGroup && (
            <button
              type="button"
              onClick={() => onKillGroup(group)}
              disabled={isKilling}
              aria-label={`Close all apps in ${group.name}`}
              title={`Close / kill all running applications in ${group.name}`}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-danger bg-danger/10 hover:bg-danger/20 border border-danger/25 transition-colors duration-150 disabled:opacity-50"
            >
              {isKilling ? (
                <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Power size={13} aria-hidden="true" />
              )}
              <span>Close</span>
            </button>
          )}

          {showManageActions && onEditGroup && (
            <button
              type="button"
              onClick={() => onEditGroup(group)}
              aria-label={`Edit group ${group.name}`}
              title={`Edit ${group.name} in dedicated window`}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-text-secondary hover:text-accent-primary hover:bg-accent-soft transition-colors duration-150"
            >
              <Pencil size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}

          {showManageActions && onDeleteGroup && (
            <button
              type="button"
              onClick={() => onDeleteGroup(group)}
              aria-label={`Delete group ${group.name}`}
              title={`Delete ${group.name}`}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-text-secondary hover:text-danger hover:bg-danger/10 transition-colors duration-150"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Hairline-Divided Drawer List */}
      <div
        id={`group-folder-content-${group.id}`}
        ref={contentRef}
        className="accordion-grid rounded-b-xl overflow-hidden"
        data-expanded={isExpanded}
        aria-hidden={!isExpanded}
        style={{ visibility: isExpanded ? 'visible' : 'hidden' }}
      >
        <div className="accordion-inner">
          <div className="border-t border-border-light bg-surface-1/50">
            {items.length === 0 ? (
              <div className="py-5 px-4 text-center">
                <p className="text-xs text-text-muted mb-2">
                  No applications or folders in this workspace yet.
                </p>
                {onEmptyAction && (
                  <button
                    type="button"
                    onClick={() => onEmptyAction(group)}
                    className="text-xs font-medium text-accent-primary hover:underline inline-flex items-center gap-1"
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>{emptyActionLabel}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-border-light">
                {items.map((item) => {
                  const effectiveEnabled = isItemEnabledInGroup(group, item);
                  const scopedItem =
                    effectiveEnabled === item.enabled
                      ? item
                      : { ...item, enabled: effectiveEnabled };

                  return (
                    <StartupItemCard
                      key={item.id}
                      item={scopedItem}
                      variant="row"
                      compactMode={compactMode}
                      showExecutionActions={showExecutionActions}
                      busyAction={busyItems[item.id] ?? null}
                      onToggle={
                        onToggleGroupItem
                          ? (itemId, enabled) => onToggleGroupItem(group.id, itemId, enabled)
                          : onToggleItem
                      }
                      onEdit={onEditItem}
                      onRemove={onRemoveItem}
                      onRemoveFromGroup={
                        onRemoveFromGroup ? (target) => onRemoveFromGroup(group, target) : undefined
                      }
                      onLaunch={onLaunchItem}
                      onMinimize={onMinimizeItem}
                      onClose={onCloseItem}
                      onKill={onKillItem}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
