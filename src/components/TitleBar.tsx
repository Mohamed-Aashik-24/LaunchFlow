import { useState } from 'react';
import { Minus, Square, X, Rocket, Power } from 'lucide-react';

interface TitleBarProps {
  version?: string;
}

export default function TitleBar({ version = '1.0.0' }: TitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  const handleMinimize = async () => {
    try {
      await window.launchflow.minimizeWindow();
    } catch {
      // fallback to tray
      await window.launchflow.minimizeToTray();
    }
  };

  const handleMaximize = async () => {
    try {
      await window.launchflow.maximizeWindow();
      setIsMaximized(!isMaximized);
    } catch {
      // ignore
    }
  };

  const handleClose = async () => {
    try {
      await window.launchflow.closeWindow();
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-10 w-full bg-bg-sidebar border-b border-border flex items-center justify-between select-none px-3 z-50 shrink-0">
      {/* Left branding */}
      <div className="flex items-center gap-2">
        <div className="w-5 h-5 rounded-md bg-accent-primary/20 flex items-center justify-center text-accent-primary">
          <Rocket size={12} />
        </div>
        <span className="text-xs font-semibold text-text-primary tracking-tight">
          LaunchFlow
        </span>
        <span className="text-[10px] text-text-muted bg-bg-card px-1.5 py-0.5 rounded border border-border">
          v{version}
        </span>
      </div>

      {/* Middle title */}
      <div className="text-[11px] text-text-muted hidden sm:block">
        Intelligent Windows Startup Manager
      </div>

      {/* Right Window Controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={handleMinimize}
          title="Minimize Window"
          className="flex items-center justify-center w-8 h-7 rounded text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors duration-150"
        >
          <Minus size={14} />
        </button>
        <button
          onClick={handleMaximize}
          title={isMaximized ? 'Restore Window' : 'Maximize Window'}
          className="flex items-center justify-center w-8 h-7 rounded text-text-secondary hover:text-text-primary hover:bg-bg-hover transition-colors duration-150"
        >
          <Square size={12} />
        </button>
        <button
          onClick={handleClose}
          title="Close Window (Minimizes to tray or exits based on settings)"
          className="flex items-center justify-center w-8 h-7 rounded text-text-secondary hover:text-white hover:bg-danger transition-colors duration-150"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
