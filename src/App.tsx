import { useEffect, useState, useCallback, useRef } from 'react';
import type { AppSettings } from './types';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Items from './pages/Items';
import Groups from './pages/Groups';
import Settings, { type SettingsTab } from './pages/Settings';
import About from './pages/About';
import AddItemStandalone from './components/AddItemStandalone';
import AddGroupStandalone from './components/AddGroupStandalone';
import ConfirmStandalone from './components/ConfirmStandalone';
import ConfirmDialog from './components/ConfirmDialog';
import type { ConfirmWindowOptions } from './types';
import { subscribeMockConfirm } from './dev/mockLaunchflow';

export type Page = 'dashboard' | 'items' | 'groups' | 'settings' | 'about';

function mapRouteToPage(route: string): { page: Page; settingsTab?: SettingsTab } {
  const normalized = route.replace(/^\/+/, '').toLowerCase();
  switch (normalized) {
    case 'apps':
    case 'folders':
    case 'items':
      return { page: 'items' };
    case 'groups':
      return { page: 'groups' };
    case 'settings':
      return { page: 'settings', settingsTab: 'preferences' };
    case 'history':
      return { page: 'settings', settingsTab: 'history' };
    case 'about':
      return { page: 'about' };
    case 'dashboard':
    default:
      return { page: 'dashboard' };
  }
}

function App() {
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('preferences');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [version, setVersion] = useState('1.0.0');
  const [dataVersion, setDataVersion] = useState(0);
  const ipcListenersRegisteredRef = useRef(false);

  // Check if opened as standalone separate window
  const urlParams = new URLSearchParams(window.location.search);
  const isStandaloneAdd = urlParams.get('window') === 'add-item';
  const standaloneMode = (urlParams.get('mode') as 'application' | 'folder') || 'application';
  const standaloneItemId = urlParams.get('itemId');

  const isStandaloneGroup = urlParams.get('window') === 'group';
  const standaloneGroupId = urlParams.get('groupId');

  const isStandaloneConfirm = urlParams.get('window') === 'confirm';
  const confirmRequestId = urlParams.get('requestId') || '';
  const confirmTitle = urlParams.get('title') || 'Confirm Action';
  const confirmMessage = urlParams.get('message') || '';
  const confirmLabel = urlParams.get('confirmLabel') || 'Confirm';
  const cancelLabel = urlParams.get('cancelLabel') || 'Cancel';
  const confirmVariant = urlParams.get('confirmVariant') === 'danger' ? 'danger' : 'primary';

  const [mockConfirmReq, setMockConfirmReq] = useState<(ConfirmWindowOptions & { resolve: (c: boolean) => void }) | null>(null);

  useEffect(() => {
    return subscribeMockConfirm((req) => {
      setMockConfirmReq(req);
    });
  }, []);

  const applyTheme = useCallback((theme: AppSettings['theme'], accentColor?: string) => {
    const html = document.documentElement;
    if (theme === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      html.classList.toggle('light', !prefersDark);
    } else {
      html.classList.toggle('light', theme === 'light');
    }

    if (accentColor && /^#[0-9A-Fa-f]{6}$/.test(accentColor)) {
      html.style.setProperty('--accent-primary', accentColor);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const [s, info] = await Promise.all([
          window.launchflow.getSettings(),
          window.launchflow.getAppInfo(),
        ]);
        if (!active) return;
        if (s && !('error' in s)) {
          setSettings(s);
          applyTheme(s.theme, s.accentColor);
        }
        if (info && !('error' in info)) {
          setVersion(info.version);
        }
      } catch {
        // fallback defaults apply cleanly
      }
    };

    loadInitial();

    // Register IPC event listeners once to prevent stacking across StrictMode / route changes
    if (!ipcListenersRegisteredRef.current) {
      ipcListenersRegisteredRef.current = true;
      window.launchflow.onItemsUpdated?.(() => {
        setDataVersion((v) => v + 1);
      });
      window.launchflow.onGroupsUpdated?.(() => {
        setDataVersion((v) => v + 1);
      });
      window.launchflow.onNavigate?.((route: string) => {
        const mapped = mapRouteToPage(route);
        setCurrentPage(mapped.page);
        if (mapped.settingsTab) {
          setSettingsTab(mapped.settingsTab);
        }
      });
    }

    return () => {
      active = false;
    };
  }, [applyTheme]);

  useEffect(() => {
    if (settings) {
      applyTheme(settings.theme, settings.accentColor);
    }
  }, [settings, applyTheme]);

  // Listen for OS theme changes when theme === 'system'
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (settings?.theme === 'system') {
        applyTheme('system', settings?.accentColor);
      }
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings, applyTheme]);

  const handleSettingsChange = useCallback((newSettings: AppSettings) => {
    setSettings(newSettings);
  }, []);

  const handleNavigate = useCallback((page: Page) => {
    setCurrentPage(page);
    if (page === 'settings') {
      setSettingsTab('preferences');
    }
  }, []);

  if (isStandaloneAdd) {
    return <AddItemStandalone mode={standaloneMode} itemId={standaloneItemId} />;
  }

  if (isStandaloneGroup) {
    return <AddGroupStandalone groupId={standaloneGroupId} />;
  }

  if (isStandaloneConfirm) {
    return (
      <ConfirmStandalone
        requestId={confirmRequestId}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        confirmVariant={confirmVariant}
      />
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard settings={settings} dataVersion={dataVersion} />;
      case 'items':
        return <Items settings={settings} dataVersion={dataVersion} />;
      case 'groups':
        return <Groups settings={settings} dataVersion={dataVersion} />;
      case 'settings':
        return settings ? (
          <Settings
            settings={settings}
            onSettingsChange={handleSettingsChange}
            initialTab={settingsTab}
          />
        ) : null;
      case 'about':
        return <About version={version} />;
      default:
        return <Dashboard settings={settings} dataVersion={dataVersion} />;
    }
  };

  return (
    <div className="flex h-screen w-screen bg-surface-0 overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-accent-primary focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        version={version}
        customTitle={settings?.customTitle}
      />
      <main id="main-content" tabIndex={-1} className="flex-1 h-full overflow-y-auto overflow-x-hidden">
        {renderPage()}
      </main>
      {mockConfirmReq && (
        <ConfirmDialog
          isOpen={true}
          title={mockConfirmReq.title}
          message={mockConfirmReq.message}
          confirmLabel={mockConfirmReq.confirmLabel}
          confirmVariant={mockConfirmReq.confirmVariant}
          onConfirm={() => {
            mockConfirmReq.resolve(true);
            setMockConfirmReq(null);
          }}
          onCancel={() => {
            mockConfirmReq.resolve(false);
            setMockConfirmReq(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
