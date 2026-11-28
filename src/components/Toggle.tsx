interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export default function Toggle({ checked, onChange, disabled = false, ariaLabel }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`
        relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border
        transition-colors duration-150
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}
        ${
          checked
            ? 'bg-accent-primary border-accent-primary'
            : 'bg-surface-3 border-border-strong'
        }
      `}
    >
      <span
        aria-hidden="true"
        className={`
          inline-block h-4 w-4 rounded-full bg-white shadow-sm
          transition-transform duration-150
          ${checked ? 'translate-x-[22px]' : 'translate-x-[3px]'}
        `}
      />
    </button>
  );
}
