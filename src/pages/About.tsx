import {
  ShieldCheck,
  Zap,
  FolderSync,
  Heart,
  Cpu,
  Monitor,
} from 'lucide-react';
import Header from '../components/Header';
import LaunchFlowLogo from '../components/LaunchFlowLogo';

interface AboutProps {
  version: string;
}

export default function About({ version }: AboutProps) {
  return (
    <div className="w-full p-6 md:p-7 space-y-7 animate-fade-in">
      {/* Header */}
      <Header
        title="About LaunchFlow"
        subtitle="Intelligent Windows Startup Manager for modern workflows"
      />

      {/* Main Branding Card */}
      <div className="bg-bg-card border border-border rounded-3xl p-8 shadow-card flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
        <LaunchFlowLogo size={88} showGlow={true} className="shrink-0" />
        <div className="space-y-1">
          <div className="flex items-center justify-center md:justify-start gap-3">
            <h2 className="text-2xl font-bold text-text-primary tracking-tight">
              LaunchFlow
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent-primary border border-accent-border tabular-nums">
              v{version}
            </span>
          </div>
          <p className="text-sm text-text-secondary leading-relaxed">
            Eliminate repetitive startup chores. Configure applications, custom executables, and local folders to launch automatically with custom staggered delays every time you sign in to Windows.
          </p>
          <div className="pt-2 flex items-center justify-center md:justify-start gap-2 text-xs text-text-muted">
            <Monitor size={14} />
            <span>Built for Windows 10 & Windows 11</span>
          </div>
        </div>
      </div>

      {/* Core Features */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-text-primary tracking-tight">
          Key Capabilities
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-bg-card border border-border rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2.5 text-accent-primary">
              <Zap size={18} />
              <h4 className="text-sm font-medium text-text-primary">
                Genuine Windows Startup Integration
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Creates and coordinates native Windows <code>.lnk</code> shortcuts inside <code>shell:startup</code> without tampering with unrelated registry entries or services.
            </p>
          </div>

          <div className="bg-bg-card border border-border rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2.5 text-success">
              <FolderSync size={18} />
              <h4 className="text-sm font-medium text-text-primary">
                Separate Folder & App Handling
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Open cloud sync folders (e.g., OneDrive, Projects) directly in File Explorer independently from running the background sync app.
            </p>
          </div>

          <div className="bg-bg-card border border-border rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2.5 text-warning">
              <Cpu size={18} />
              <h4 className="text-sm font-medium text-text-primary">
                Independent Launch Delays
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Stagger heavy programs (0s, 10s, 30s) using reliable VBS delay launchers to keep system boot smooth, responsive, and stutter-free.
            </p>
          </div>

          <div className="bg-bg-card border border-border rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2.5 text-accent-secondary">
              <ShieldCheck size={18} />
              <h4 className="text-sm font-medium text-text-primary">
                Zero Administrator Privilege Bloat
              </h4>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Runs strictly within current user permissions. Does not disable security controls, require elevation, or run unverified scripts.
            </p>
          </div>
        </div>
      </div>

      {/* Tech Stack */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-text-primary tracking-tight">
          Architecture & Technology Stack
        </h3>
        <div className="bg-bg-card border border-border rounded-2xl p-6 shadow-card space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-text-muted">Desktop Framework</p>
              <p className="font-medium text-text-primary mt-0.5">Electron 33 + Node.js</p>
            </div>
            <div>
              <p className="text-text-muted">Frontend UI</p>
              <p className="font-medium text-text-primary mt-0.5">React 18 + TypeScript</p>
            </div>
            <div>
              <p className="text-text-muted">Bundler & Dev Server</p>
              <p className="font-medium text-text-primary mt-0.5">Vite 6</p>
            </div>
            <div>
              <p className="text-text-muted">Styling & Design System</p>
              <p className="font-medium text-text-primary mt-0.5">Tailwind CSS</p>
            </div>
            <div>
              <p className="text-text-muted">Icons</p>
              <p className="font-medium text-text-primary mt-0.5">Lucide React</p>
            </div>
            <div>
              <p className="text-text-muted">Security Architecture</p>
              <p className="font-medium text-text-primary mt-0.5">ContextIsolation + Preload IPC</p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-xs text-text-muted pt-4 border-t border-border-light">
        <div className="flex items-center gap-1.5">
          <span>Crafted with</span>
          <Heart size={13} className="text-danger fill-danger" />
          <span>for Windows users</span>
        </div>
        <div>LaunchFlow &copy; {new Date().getFullYear()}</div>
      </div>
    </div>
  );
}
