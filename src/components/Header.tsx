import type { ReactNode } from 'react';

interface HeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export default function Header({ title, subtitle, actions }: HeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4 mb-5 min-w-0">
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-semibold text-text-primary tracking-tight truncate [text-wrap:balance]">
          {title}
        </h2>
        {subtitle && (
          <p className="text-sm text-text-secondary mt-1 truncate" title={subtitle}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 shrink-0 flex-nowrap">{actions}</div>
      )}
    </header>
  );
}
