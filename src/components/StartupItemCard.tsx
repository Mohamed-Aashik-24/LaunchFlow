import { memo } from 'react';
import {
  AppWindow,
  FolderOpen,
  Play,
  Pencil,
  Trash2,
  Clock,
  Minus,
  SquareX,
  XCircle,
  RefreshCw,
  FolderMinus,
} from 'lucide-react';
import type { StartupItem } from '../types';
import Toggle from './Toggle';

export type BusyItemAction = 'launch' | 'minimize' | 'close' | 'kill';

interface StartupItemCardProps {
  item: StartupItem;
  compactMode?: boolean;
  busyAction?: BusyItemAction | null;
  variant?: 'row' | 'standalone';
  showExecutionActions?: boolean;
  onToggle?: (id: string, enabled: boolean) => void;
  onEdit?: (item: StartupItem) => void;
  onRemove?: (item: StartupItem) => void;
  onRemoveFromGroup?: (item: StartupItem) => void;
  onLaunch?: (id: string) => void;
  onMinimize?: (item: StartupItem) => void;
  onClose?: (item: StartupItem) => void;
  onKill?: (item: StartupItem) => void;
}

const StartupItemCard = memo(function StartupItemCard({
  item,
  compactMode = false,
  busyAction = null,
  variant = 'standalone',
  showExecutionActions = true,
  onToggle,
  onEdit,
  onRemove,
  onRemoveFromGroup,
  onLaunch,
  onMinimize,
  onClose,
  onKill,
}: StartupItemCardProps) {
  const isApp = item.type === 'application';
  const Icon = isApp ? AppWindow : FolderOpen;
  const isBusy = busyAction !== null;

  const containerClasses =
    variant === 'row'
      ? `group flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2 transition-[background-color,opacity] duration-150 hover:bg-surface-3/60 ${
          compactMode ? 'px-4 py-2.5' : 'px-5 py-3.5'
        } ${item.enabled ? '' : 'opacity-70 hover:opacity-100'}`
      : `group flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2 bg-surface-2 border rounded-xl transition-[border-color,background-color,opacity] duration-150 ${
          compactMode ? 'px-4 py-2.5' : 'px-5 py-3.5'
        } ${
          item.enabled
            ? 'border-border hover:border-border-strong'
            : 'border-border-light opacity-70 hover:opacity-100'
        }`;

  return (
    <div className={containerClasses}>
      {/* Left: Status Indicator + Type Icon + Name (+ optional Delay pill) */}
      <div className="flex items-center gap-3.5 min-w-[180px] flex-1 overflow-hidden">
        <span
          aria-hidden="true"
          title={item.enabled ? 'Enabled on startup' : 'Disabled on startup'}
          className={`w-2 h-2 rounded-full shrink-0 ${
            item.enabled ? 'bg-success' : 'bg-border-strong'
          }`}
        />

        <div
          className={`flex items-center justify-center rounded-xl shrink-0 ${
            compactMode ? 'w-8 h-8' : 'w-9 h-9'
          } ${
            item.enabled
              ? isApp
                ? 'bg-accent-soft text-accent-primary'
                : 'bg-success/10 text-success'
              : 'bg-surface-3 text-text-muted'
          }`}
        >
          <Icon size={compactMode ? 16 : 18} aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1 flex items-center gap-2">
          <h4
            className="text-sm font-medium text-text-primary truncate max-w-full"
            title={item.path}
          >
            {item.name}
          </h4>
          {item.delay > 0 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] font-medium bg-warning/10 text-warning shrink-0 tabular-nums"
              title={`Launches after ${item.delay}s delay`}
            >
              <Clock size={11} aria-hidden="true" />
              {item.delay}s
            </span>
          )}
        </div>
      </div>

      {/* Right: Medium Action Controls (+ Run/Open & Toggle when execution enabled) */}
      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {showExecutionActions && isApp && onMinimize && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onMinimize(item)}
            aria-label={`Minimize ${item.name}`}
            title={`Minimize ${item.name}`}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-surface-2 hover:bg-accent-soft text-text-secondary hover:text-accent-primary border border-border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busyAction === 'minimize' ? (
              <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Minus size={15} aria-hidden="true" />
            )}
          </button>
        )}

        {showExecutionActions && isApp && onClose && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onClose(item)}
            aria-label={`Close ${item.name} window`}
            title={`Close ${item.name} gracefully`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-surface-2 hover:bg-warning/15 text-text-secondary hover:text-warning border border-border hover:border-warning/30 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busyAction === 'close' ? (
              <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <SquareX size={14} aria-hidden="true" />
            )}
            <span className="hidden md:inline">Close</span>
          </button>
        )}

        {showExecutionActions && isApp && onKill && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onKill(item)}
            aria-label={`Force close ${item.name} process`}
            title={`Close ${item.name} process tree`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-danger bg-danger/10 hover:bg-danger/20 border border-danger/25 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busyAction === 'kill' ? (
              <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <XCircle size={14} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Kill</span>
          </button>
        )}

        {onEdit && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEdit(item)}
            aria-label={`Edit ${item.name}`}
            title={`Edit ${item.name} in dedicated window`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-surface-2 hover:bg-accent-soft text-text-primary hover:text-accent-primary border border-border hover:border-accent-border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Pencil size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Edit</span>
          </button>
        )}

        {onRemoveFromGroup && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRemoveFromGroup(item)}
            aria-label={`Remove ${item.name} from group`}
            title={`Remove ${item.name} from this group`}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-surface-2 hover:bg-warning/10 text-text-secondary hover:text-warning border border-border transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FolderMinus size={15} aria-hidden="true" />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRemove(item)}
            aria-label={`Delete ${item.name}`}
            title={`Delete ${item.name} from LaunchFlow`}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-surface-2 hover:bg-danger/10 text-text-secondary hover:text-danger border border-border hover:border-danger/30 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        )}

        {showExecutionActions && onLaunch && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onLaunch(item.id)}
            aria-label={isApp ? `Launch ${item.name}` : `Open ${item.name} folder`}
            title={isApp ? `Launch ${item.name}` : `Open ${item.name} in File Explorer`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-surface-3 hover:bg-success/15 text-text-primary hover:text-success border border-border hover:border-success/30 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busyAction === 'launch' ? (
              <RefreshCw size={14} className="animate-spin text-success" aria-hidden="true" />
            ) : (
              <Play size={13} aria-hidden="true" />
            )}
            <span>{isApp ? 'Run' : 'Open'}</span>
          </button>
        )}

        {showExecutionActions && onToggle && (
          <Toggle
            checked={item.enabled}
            ariaLabel={`Enable ${item.name} on startup`}
            onChange={(enabled) => onToggle(item.id, enabled)}
          />
        )}
      </div>
    </div>
  );
});

export default StartupItemCard;
