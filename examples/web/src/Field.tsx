export type FieldProps = {
  /** What to enter, in a few words. */
  label: string;
  value?: string;
  /** An example of the answer, not the label again. */
  placeholder?: string;
  /** Help that stays under the input. Hidden while there's an error. */
  hint?: string;
  /** What's wrong, said as how to fix it. */
  error?: string;
  disabled?: boolean;
};

export function Field({ label, value, placeholder, hint, error, disabled }: FieldProps) {
  return (
    <label className="field" data-error={error}>
      {label}
      <input key={value} defaultValue={value} placeholder={placeholder} disabled={disabled} />
      {error ? <small>{error}</small> : hint && <small className="hint">{hint}</small>}
    </label>
  );
}
