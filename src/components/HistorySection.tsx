import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History as HistoryIcon,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Trash2,
  RefreshCw,
  AppWindow,
  FolderOpen,
  Filter,
} from 'lucide-react';
import type { HistoryEntry } from '../types';

interface HistorySectionProps {
  onToast?: (message: string, type?: 'success' | 'error') => void;
}

export default function HistorySection({ onToast }: HistorySectionProps) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const data = await window.launchflow.getHistory();
      if (Array.isArray(data)) {
        setHistory(data);
      } else if (data && typeof data === 'object' && 'error' in data) {
        const msg = String((data as { error: string }).error);
        setErrorMessage(msg);
        onToast?.(`Failed to load history: ${msg}`, 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setErrorMessage(msg);
      onToast?.(`Failed to load history: ${msg}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleClearHistory = async () => {
    const confirmed = await window.launchflow.openConfirmWindow({
      title: 'Clear Launch History',
      message: 'Clear the entire launch history log? This action cannot be undone.',
      confirmLabel: 'Clear All',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    try {
      const res: unknown = await window.launchflow.clearHistory();
      if (res && typeof res === 'object' && 'error' in res) {
        onToast?.(`Failed to clear history: ${String((res as { error: unknown }).error)}`, 'error');
      } else {
        setHistory([]);
        onToast?.('Launch history cleared', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      onToast?.(`Failed to clear history: ${msg}`, 'error');
    }
  };

  const filteredHistory = useMemo(() => {
    return history
      .filter((entry) => {
        if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
        if (typeFilter !== 'all' && entry.itemType !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [history, statusFilter, typeFilter]);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    []
  );

  const formatTimestamp = (iso: string) => {
    try {
      return dateFormatter.format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const getStatusBadge = (status: HistoryEntry['status']) => {
    switch (status) {
      case 'success':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-success/10 text-success border border-success/20">
            <CheckCircle2 size={12} aria-hidden="true" />
            Success
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-danger/10 text-danger border border-danger/20">
            <XCircle size={12} aria-hidden="true" />
            Failed
          </span>
        );
      case 'not_found':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-warning/10 text-warning border border-warning/20">
            <AlertTriangle size={12} aria-hidden="true" />
            Not Found
          </span>
        );
      case 'access_denied':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-danger/10 text-danger border border-danger/20">
            <XCircle size={12} aria-hidden="true" />
            Access Denied
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-surface-3 text-text-muted border border-border">
            <Clock size={12} aria-hidden="true" />
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-surface-3 text-text-secondary">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-2 border border-border px-4 py-3 rounded-xl shadow-card">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Filter size={15} className="text-text-muted" aria-hidden="true" />
          <label htmlFor="history-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="history-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-surface-input border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="not_found">File Not Found</option>
            <option value="access_denied">Access Denied</option>
          </select>

          <label htmlFor="history-type-filter" className="sr-only">
            Filter by item type
          </label>
          <select
            id="history-type-filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-surface-input border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="application">Applications</option>
            <option value="folder">Folders</option>
          </select>

          <span className="text-xs text-text-muted tabular-nums ml-1">
            {filteredHistory.length} of {history.length} records
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClearHistory}
            disabled={history.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-primary bg-surface-3 hover:bg-surface-2 border border-border rounded-lg transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 size={14} className="text-danger" aria-hidden="true" />
            <span>Clear History</span>
          </button>
          <button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            aria-label="Refresh launch history"
            title="Refresh log"
            className="p-2 text-text-secondary hover:text-text-primary bg-surface-3 hover:bg-surface-2 border border-border rounded-lg transition-colors duration-150"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-3.5 rounded-xl border border-danger/30 bg-danger/10 text-danger text-xs"
        >
          <XCircle size={16} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* History Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-2xl">
          <RefreshCw size={22} className="animate-spin text-accent-primary mb-3" aria-hidden="true" />
          <p className="text-sm text-text-secondary">Loading history records…</p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface-2 border border-border rounded-2xl text-center">
          <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent-primary flex items-center justify-center mb-3">
            <HistoryIcon size={22} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-text-primary mb-1">
            No launch history recorded
          </h3>
          <p className="text-xs text-text-muted max-w-md">
            When startup items are launched automatically or manually, execution diagnostics and timestamps appear here.
          </p>
        </div>
      ) : (
        <div className="bg-surface-2 border border-border rounded-2xl overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-surface-input border-b border-border text-text-secondary font-medium uppercase tracking-wider">
                <tr>
                  <th className="w-[22%] py-3 px-3">Item Name</th>
                  <th className="w-[12%] py-3 px-3">Type</th>
                  <th className="w-[24%] py-3 px-3">Timestamp</th>
                  <th className="w-[15%] py-3 px-3">Status</th>
                  <th className="w-[9%] py-3 px-3">Time</th>
                  <th className="w-[18%] py-3 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {filteredHistory.map((entry) => {
                  const isApp = entry.itemType === 'application';
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-surface-3/60 transition-colors duration-150"
                    >
                      <td className="py-3 px-3 font-medium text-text-primary">
                        <div className="flex items-center gap-2 min-w-0">
                          {isApp ? (
                            <AppWindow size={14} className="text-accent-primary shrink-0" aria-hidden="true" />
                          ) : (
                            <FolderOpen size={14} className="text-success shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate" title={entry.itemName}>
                            {entry.itemName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-text-secondary capitalize truncate">
                        {entry.itemType}
                      </td>
                      <td
                        className="py-3 px-3 text-text-muted truncate tabular-nums"
                        title={formatTimestamp(entry.timestamp)}
                      >
                        {formatTimestamp(entry.timestamp)}
                      </td>
                      <td className="py-3 px-3">{getStatusBadge(entry.status)}</td>
                      <td className="py-3 px-3 text-text-muted tabular-nums whitespace-nowrap">
                        {entry.duration !== undefined ? `${entry.duration} ms` : '—'}
                      </td>
                      <td
                        className="py-3 px-3 text-danger truncate"
                        title={entry.errorMessage || ''}
                      >
                        {entry.errorMessage || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
