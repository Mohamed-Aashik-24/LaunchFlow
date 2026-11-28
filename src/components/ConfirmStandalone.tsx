import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ConfirmStandaloneProps {
  requestId: string;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmVariant: 'danger' | 'primary';
}

export default function ConfirmStandalone({
  requestId,
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmVariant,
}: ConfirmStandaloneProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);

  const respond = (confirmed: boolean) => {
    if (submitting) return;
    setSubmitting(true);
    window.launchflow.respondConfirmWindow(requestId, confirmed).catch(() => {
      window.close();
    });
  };

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const height = Math.ceil(el.offsetHeight + 2);
    window.launchflow.resizeSubwindow?.(height);
  }, [title, message, confirmLabel, cancelLabel]);

  useEffect(() => {
    cancelBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        respond(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="w-screen h-screen bg-surface-1 text-text-primary border border-border-strong overflow-hidden select-none drag">
      <div ref={boxRef} className="w-full p-5 space-y-4">
        <div>
          <h1 className="text-sm font-semibold text-text-primary leading-snug">{title}</h1>
          <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">{message}</p>
        </div>

        <div className="flex items-center justify-end gap-2 no-drag">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={submitting}
            onClick={() => respond(false)}
            className="px-3.5 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary bg-surface-3 border border-border rounded-lg transition-colors duration-150 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => respond(true)}
            className={`px-3.5 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors duration-150 disabled:opacity-50 ${
              confirmVariant === 'danger'
                ? 'bg-danger hover:bg-danger/90'
                : 'bg-accent-primary hover:bg-accent-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
