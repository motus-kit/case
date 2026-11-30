type FieldProps = { label: string; value?: string; placeholder?: string; error?: string };

export function Field({ label, value, placeholder, error }: FieldProps) {
  return (
    <label className="field" data-error={error}>
      {label}
      <input key={value} defaultValue={value} placeholder={placeholder} />
      {error && <small>{error}</small>}
    </label>
  );
}
