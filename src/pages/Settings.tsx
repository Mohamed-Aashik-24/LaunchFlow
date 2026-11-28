import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sun,
  Moon,
  Laptop,
  FolderOpen,
  Download,
  Upload,
  RotateCcw,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Clock,
  Palette,
  Check,
  Type,
  Sliders,
  History as HistoryIcon,
} from 'lucide-react';
import type { AppSettings } from '../types';
import Header from '../components/Header';
import Toggle from '../components/Toggle';
import HistorySection from '../components/HistorySection';

export type SettingsTab = 'preferences' | 'history';

interface SettingsProps {
  settings: AppSettings;
  onSettingsChange: (newSettings: AppSettings) => void;
  initialTab?: SettingsTab;
}

const DEFAULT_DELAY_OPTIONS = [
  { label: '0 seconds (Instant)', value: 0 },
  { label: '5 seconds', value: 5 },
  { label: '10 seconds', value: 10 },
  { label: '15 seconds', value: 15 },
  { label: '30 seconds', value: 30 },
  { label: '60 seconds', value: 60 },
];

const ACCENT_PRESETS = [
  { name: 'LaunchFlow Purple', value: '#7C5CFC' },
  { name: 'Electric Blue', value: '#3B82F6' },
  { name: 'Emerald Green', value: '#10B981' },
  { name: 'Cyber Rose', value: '#F43F5E' },
  { name: 'Sunset Amber', value: '#F59E0B' },
  { name: 'Vivid Cyan', value: '#06B6D4' },
  { name: 'Crimson Red', value: '#EF4444' },
  { name: 'Slate Steel', value: '#64748B' },
];

function extractError(res: unknown): string | null {
  if (res && typeof res === 'object' && 'error' in res) {
    const err = (res as { error?: unknown }).error;
    if (typeof err === 'string' && err.trim()) return err;
  }
  return null;
}

export default function Settings({
  settings,
  onSettingsChange,
  initialTab = 'preferences',
}: SettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [customTitleDraft, setCustomTitleDraft] = useState(settings.customTitle || '');
  const [hexDraft, setHexDraft] = useState(settings.accentColor || '#7C5CFC');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setCustomTitleDraft(settings.customTitle || '');
  }, [settings.customTitle]);

  useEffect(() => {
    if (settings.accentColor) {
      setHexDraft(settings.accentColor);
    }
  }, [settings.accentColor]);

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

  const updateSetting = useCallback(
    async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      try {
        const res = await window.launchflow.updateSettings({ [key]: value });
        const err = extractError(res);
        if (err) {
          showToast(`Failed to update setting: ${err}`, 'error');
          return;
        }
        onSettingsChange(res);
        showToast('Settings saved');
      } catch (err) {
        showToast(
          `Failed to update setting: ${err instanceof Error ? err.message : 'Unknown error'}`,
          'error'
        );
      }
    },
    [onSettingsChange, showToast]
  );

  const handleCustomTitleCommit = () => {
    const normalized = customTitleDraft.trim();
    if (normalized !== (settings.customTitle || '')) {
      updateSetting('customTitle', normalized);
    }
  };

  const handleHexChange = (value: string) => {
    setHexDraft(value);
    if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
      updateSetting('accentColor', value);
    }
  };

  const handleOpenStartupFolder = async () => {
    try {
      const res: unknown = await window.launchflow.openStartupFolder();
      const err = extractError(res);
      if (err) {
        showToast(`Failed to open Startup folder: ${err}`, 'error');
      } else {
        showToast('Opened Windows Startup folder');
      }
    } catch (err) {
      showToast(
        `Failed to open Startup folder: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
    }
  };

  const handleOpenDataDirectory = async () => {
    try {
      const res: unknown = await window.launchflow.openDataDirectory();
      const err = extractError(res);
      if (err) {
        showToast(`Failed to open data directory: ${err}`, 'error');
      } else {
        showToast('Opened AppData directory');
      }
    } catch (err) {
      showToast(
        `Failed to open data directory: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
    }
  };

  const handleExportConfig = async () => {
    try {
      const result = await window.launchflow.exportConfig();
      if (result.success) {
        showToast(`Configuration exported to ${result.path}`);
      } else if (result.error) {
        showToast(`Export failed: ${result.error}`, 'error');
      }
    } catch (err) {
      showToast(
        `Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
    }
  };

  const handleImportConfig = async () => {
    try {
      const result = await window.launchflow.importConfig();
      if (result.success) {
        showToast('Configuration imported');
        const newSettings = await window.launchflow.getSettings();
        const err = extractError(newSettings);
        if (!err) {
          onSettingsChange(newSettings);
        }
      } else if (result.error) {
        showToast(`Import failed: ${result.error}`, 'error');
      }
    } catch (err) {
      showToast(
        `Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
    }
  };

  const handleResetSettings = async () => {
    const confirmed = await window.launchflow.openConfirmWindow({
      title: 'Reset Application Settings',
      message: 'Restore application preferences to factory defaults? Your startup items and groups will be preserved.',
      confirmLabel: 'Reset',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    try {
      const reset = await window.launchflow.resetSettings();
      const err = extractError(reset);
      if (err) {
        showToast(`Reset failed: ${err}`, 'error');
      } else {
        onSettingsChange(reset);
        showToast('Application settings reset to defaults');
      }
    } catch (err) {
      showToast(
        `Reset failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
    }
  };

  return (
    <div className="w-full p-6 md:p-7 space-y-6 animate-fade-in">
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
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header with Settings Tabs */}
      <Header
        title="Settings"
        subtitle="Configure launch behavior, appearance, and inspect execution logs"
        actions={
          <div
            role="tablist"
            aria-label="Settings sections"
            className="inline-flex items-center gap-1 bg-surface-1 border border-border p-1 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preferences'}
              onClick={() => setActiveTab('preferences')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
                activeTab === 'preferences'
                  ? 'bg-surface-3 text-text-primary shadow-card'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Sliders size={13} aria-hidden="true" />
              <span>Preferences</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
                activeTab === 'history'
                  ? 'bg-surface-3 text-text-primary shadow-card'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <HistoryIcon size={13} aria-hidden="true" />
              <span>Launch History</span>
            </button>
          </div>
        }
      />

      {activeTab === 'history' ? (
        <HistorySection onToast={showToast} />
      ) : (
        <div className="space-y-8">
          {/* General Preferences */}
          <section className="space-y-3" aria-labelledby="settings-general-heading">
            <h3
              id="settings-general-heading"
              className="text-sm font-semibold text-text-primary tracking-tight"
            >
              General Preferences
            </h3>

            <div className="bg-surface-2 border border-border rounded-2xl divide-y divide-border-light shadow-card overflow-hidden">
              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    Start LaunchFlow on Windows Login
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Automatically start LaunchFlow when you sign in to Windows.
                  </p>
                </div>
                <Toggle
                  checked={settings.startWithWindows}
                  ariaLabel="Start LaunchFlow on Windows Login"
                  onChange={(val) => updateSetting('startWithWindows', val)}
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Minimize to System Tray</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Closing the window minimizes LaunchFlow to the Windows notification area instead of quitting.
                  </p>
                </div>
                <Toggle
                  checked={settings.minimizeToTray}
                  ariaLabel="Minimize to System Tray"
                  onChange={(val) => updateSetting('minimizeToTray', val)}
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    Auto-Launch Configured Items on Login
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Dispatch enabled items automatically when LaunchFlow starts at login.
                  </p>
                </div>
                <Toggle
                  checked={settings.launchEnabledOnStart}
                  ariaLabel="Auto-Launch Configured Items on Login"
                  onChange={(val) => updateSetting('launchEnabledOnStart', val)}
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Desktop Notifications</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Display Windows notifications when items finish launching or encounter errors.
                  </p>
                </div>
                <Toggle
                  checked={settings.notifications}
                  ariaLabel="Desktop Notifications"
                  onChange={(val) => updateSetting('notifications', val)}
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Start Minimized</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Launch directly to the system tray without showing the main window on login.
                  </p>
                </div>
                <Toggle
                  checked={settings.startMinimized}
                  ariaLabel="Start Minimized"
                  onChange={(val) => updateSetting('startMinimized', val)}
                />
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <label htmlFor="default-delay-select" className="text-sm font-medium text-text-primary block">
                    Default Launch Delay
                  </label>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Preset delay applied to new startup items.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Clock size={14} className="text-text-muted" aria-hidden="true" />
                  <select
                    id="default-delay-select"
                    value={settings.defaultDelay}
                    onChange={(e) => updateSetting('defaultDelay', Number(e.target.value))}
                    className="bg-surface-input border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary cursor-pointer"
                  >
                    {DEFAULT_DELAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          {/* App Customization & Personalization */}
          <section className="space-y-3" aria-labelledby="settings-custom-heading">
            <div className="flex items-center gap-2">
              <Palette size={16} className="text-accent-primary" aria-hidden="true" />
              <h3
                id="settings-custom-heading"
                className="text-sm font-semibold text-text-primary tracking-tight"
              >
                Appearance & Customization
              </h3>
            </div>

            <div className="bg-surface-2 border border-border rounded-2xl divide-y divide-border-light shadow-card overflow-hidden">
              {/* Theme Selection */}
              <div className="p-4 sm:p-5 space-y-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">Visual Theme</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Switch between dark mode, light mode, or your Windows theme preference.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  {[
                    { id: 'dark', label: 'Dark Mode', icon: Moon },
                    { id: 'light', label: 'Light Mode', icon: Sun },
                    { id: 'system', label: 'System Default', icon: Laptop },
                  ].map(({ id, label, icon: Icon }) => {
                    const active = settings.theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateSetting('theme', id as AppSettings['theme'])}
                        aria-pressed={active}
                        className={`flex-1 flex items-center justify-center gap-2.5 p-3 rounded-xl border text-xs font-semibold transition-colors duration-150 ${
                          active
                            ? 'border-accent-border bg-accent-soft text-accent-primary'
                            : 'border-border bg-surface-input text-text-secondary hover:text-text-primary hover:border-border-strong'
                        }`}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accent Color */}
              <div className="p-4 sm:p-5 space-y-3">
                <div>
                  <p className="text-sm font-medium text-text-primary">Accent Color</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Customize the highlight color used across buttons, active navigation, and focus indicators.
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  {ACCENT_PRESETS.map((preset) => {
                    const currentAccent = (settings.accentColor || '#7C5CFC').toLowerCase();
                    const isSelected = currentAccent === preset.value.toLowerCase();
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => updateSetting('accentColor', preset.value)}
                        aria-label={`Set accent color to ${preset.name}`}
                        aria-pressed={isSelected}
                        title={preset.name}
                        className={`relative flex items-center justify-center w-7 h-7 rounded-full transition-transform duration-150 ${
                          isSelected
                            ? 'scale-110 ring-2 ring-text-primary ring-offset-2 ring-offset-surface-2'
                            : 'hover:scale-105 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.value }}
                      >
                        {isSelected && <Check size={13} className="text-white drop-shadow" aria-hidden="true" />}
                      </button>
                    );
                  })}

                  <div className="flex items-center gap-2 pl-2 border-l border-border">
                    <label htmlFor="custom-accent-picker" className="sr-only">
                      Custom accent color picker
                    </label>
                    <input
                      id="custom-accent-picker"
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(hexDraft) ? hexDraft : '#7C5CFC'}
                      onChange={(e) => handleHexChange(e.target.value)}
                      className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0 p-0"
                      title="Pick custom color"
                    />
                    <label htmlFor="custom-accent-hex" className="sr-only">
                      Custom accent hex code
                    </label>
                    <input
                      id="custom-accent-hex"
                      type="text"
                      value={hexDraft}
                      onChange={(e) => handleHexChange(e.target.value)}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="#7C5CFC"
                      className="w-20 bg-surface-input border border-border rounded-lg px-2 py-1 text-xs text-text-primary font-mono focus:border-accent-primary"
                    />
                  </div>
                </div>
              </div>

              {/* Group Folder Launch State */}
              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    Open Groups as Closed Folders on Launch
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Start group folders collapsed by default when LaunchFlow opens.
                  </p>
                </div>
                <Toggle
                  checked={settings.collapseGroupsByDefault !== false}
                  ariaLabel="Open Groups as Closed Folders on Launch"
                  onChange={(val) => updateSetting('collapseGroupsByDefault', val)}
                />
              </div>

              {/* Compact Density */}
              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Compact List Density</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Reduce card padding to fit more startup items and folders on screen.
                  </p>
                </div>
                <Toggle
                  checked={Boolean(settings.compactMode)}
                  ariaLabel="Compact List Density"
                  onChange={(val) => updateSetting('compactMode', val)}
                />
              </div>

              {/* Workstation Name */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5">
                <div>
                  <label htmlFor="custom-title-input" className="text-sm font-medium text-text-primary block">
                    Workstation Name
                  </label>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Subtitle shown under LaunchFlow in the sidebar.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Type size={14} className="text-text-muted" aria-hidden="true" />
                  <input
                    id="custom-title-input"
                    type="text"
                    value={customTitleDraft}
                    onChange={(e) => setCustomTitleDraft(e.target.value)}
                    onBlur={handleCustomTitleCommit}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    autoComplete="off"
                    placeholder="Startup Manager…"
                    className="w-48 bg-surface-input border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent-primary"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Advanced & System Storage */}
          <section className="space-y-3" aria-labelledby="settings-advanced-heading">
            <h3
              id="settings-advanced-heading"
              className="text-sm font-semibold text-text-primary tracking-tight"
            >
              Advanced & System Storage
            </h3>

            <div className="bg-surface-2 border border-border rounded-2xl divide-y divide-border-light shadow-card overflow-hidden">
              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Windows Startup Folder</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Inspect the <code className="font-mono text-text-primary">shell:startup</code> directory where LaunchFlow places shortcuts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenStartupFolder}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-primary bg-surface-3 hover:bg-surface-1 border border-border rounded-lg transition-colors shrink-0"
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Open Folder</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Application Data Directory</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Open local configuration, VBS scripts, and JSON files.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenDataDirectory}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-primary bg-surface-3 hover:bg-surface-1 border border-border rounded-lg transition-colors shrink-0"
                >
                  <HardDrive size={14} aria-hidden="true" />
                  <span>Open Data Dir</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Export Configuration</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Save your startup items, groups, delays, and settings to a JSON backup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportConfig}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-primary bg-surface-3 hover:bg-surface-1 border border-border rounded-lg transition-colors shrink-0"
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Export Backup</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-text-primary">Import Configuration</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Restore items and settings from a previously exported JSON backup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleImportConfig}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-text-primary bg-surface-3 hover:bg-surface-1 border border-border rounded-lg transition-colors shrink-0"
                >
                  <Upload size={14} aria-hidden="true" />
                  <span>Import Backup</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <div>
                  <p className="text-sm font-medium text-danger">Reset Application Settings</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Restores default preferences while keeping all configured startup items and groups.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetSettings}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-danger bg-danger/10 hover:bg-danger/20 border border-danger/30 rounded-lg transition-colors shrink-0"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset Settings</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
