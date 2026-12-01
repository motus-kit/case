export type SwitchProps = {
  /** What turns on, read by screen readers and shown beside the switch. */
  label: string;
  on?: boolean;
  /** Shown but can't change, with the reason somewhere near. */
  disabled?: boolean;
  onChange?: (on: boolean) => void;
};

/** Turns a setting on or off, right away. For a choice saved with a form, use a checkbox. */
export function Switch({ label, on = false, disabled, onChange }: SwitchProps) {
  return (
    <label className="switch-row">
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange?.(!on)}
      />
      {label}
    </label>
  );
}
