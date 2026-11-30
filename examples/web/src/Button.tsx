export type ButtonProps = {
  title: string;
  disabled?: boolean;
  tone?: "normal" | "quiet" | "danger";
  onPress?: () => void;
};

export function Button({ title, disabled, tone = "normal", onPress }: ButtonProps) {
  return (
    <button type="button" className={`button ${tone}`} disabled={disabled} onClick={onPress}>
      {title}
    </button>
  );
}
