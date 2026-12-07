import {
  LayoutDashboard,
  AppWindow,
  FolderTree,
  Settings,
  Info,
} from 'lucide-react';
import type { Page } from '../App';
import LaunchFlowLogo from './LaunchFlowLogo';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  version: string;
  customTitle?: string;
}

const navItems: { page: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'items', label: 'Apps & Folders', icon: AppWindow },
  { page: 'groups', label: 'Groups', icon: FolderTree },
  { page: 'settings', label: 'Settings', icon: Settings },
  { page: 'about', label: 'About', icon: Info },
];

export default function Sidebar({ currentPage, onNavigate, version, customTitle }: SidebarProps) {
  return (
    <aside
      aria-label="Primary Navigation"
      className="relative z-30 flex flex-col h-full w-[76px] min-w-[76px] bg-surface-1 border-r border-border select-none shrink-0 overflow-visible"
    >
      {/* Static Brand Mark (Always Collapsed Rail) */}
      <div className="py-4 px-2.5 flex justify-center">
        <div
          className="flex items-center justify-center rounded-xl py-1"
          aria-label={customTitle ? `LaunchFlow — ${customTitle}` : 'LaunchFlow'}
        >
          <LaunchFlowLogo size={36} showGlow={false} />
        </div>
      </div>

      {/* Hairline Divider */}
      <div className="h-px bg-border-light mx-3" />

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-1 py-3.5 px-3 overflow-visible">
        {navItems.map(({ page, label, icon: Icon }) => {
          const isActive = currentPage === page;
          return (
            <div key={page} className="relative group">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onNavigate(page);
                }}
                aria-current={isActive ? 'page' : undefined}
                aria-label={label}
                className={`
                  relative flex items-center justify-center h-10 w-full rounded-xl text-sm font-medium
                  transition-[background-color,color] duration-150
                  ${
                    isActive
                      ? 'bg-accent-soft text-text-primary'
                      : 'text-text-secondary hover:bg-surface-3/70 hover:text-text-primary'
                  }
                `}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent-primary"
                  />
                )}
                <Icon
                  size={19}
                  aria-hidden="true"
                  className={`shrink-0 transition-colors duration-150 ${
                    isActive ? 'text-accent-primary' : 'text-text-muted group-hover:text-text-primary'
                  }`}
                />
              </button>

              <div
                role="tooltip"
                className="glass-surface absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 border border-border-strong text-text-primary text-xs font-medium rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-150 z-50 whitespace-nowrap"
              >
                {label}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Version Footer */}
      <div className="border-t border-border-light py-3.5 px-2 flex items-center justify-center">
        <span
          title={`LaunchFlow v${version}`}
          className="font-mono text-[11px] text-text-muted tabular-nums"
        >
          v{version.split('.')[0]}
        </span>
      </div>
    </aside>
  );
}
