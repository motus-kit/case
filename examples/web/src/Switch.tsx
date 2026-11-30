type SwitchProps = { label: string; on?: boolean; onChange?: (on: boolean) => void };

export function Switch({ label, on = false, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-label={label}
      aria-checked={on}
      onClick={() => onChange?.(!on)}
    />
  );
}
