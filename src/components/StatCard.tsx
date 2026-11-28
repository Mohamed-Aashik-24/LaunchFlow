import type { ReactNode, ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: number;
  icon: ComponentType<LucideProps> | ReactNode;
  color: string;
}

export default function StatCard({ title, value, icon, color }: StatCardProps) {
  const renderIcon = () => {
    if (
      typeof icon === 'function' ||
      (typeof icon === 'object' &&
        icon !== null &&
        '$$typeof' in icon &&
        String((icon as { $$typeof: symbol }).$$typeof).includes('react.forward_ref'))
    ) {
      const IconComponent = icon as ComponentType<LucideProps>;
      return <IconComponent size={18} aria-hidden="true" />;
    }
    return icon as ReactNode;
  };

  return (
    <div className="flex items-center gap-3.5 bg-surface-2 border border-border rounded-xl px-4 py-3.5 shadow-card">
      <div
        className="flex items-center justify-center w-9 h-9 rounded-lg shrink-0"
        style={{
          backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
          color,
        }}
      >
        {renderIcon()}
      </div>
      <div className="min-w-0">
        <p className="text-xl font-semibold text-text-primary leading-none tabular-nums">
          {value}
        </p>
        <p className="text-xs text-text-muted mt-1 truncate">{title}</p>
      </div>
    </div>
  );
}
