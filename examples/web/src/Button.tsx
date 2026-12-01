export type ButtonProps = {
  /** What pressing it does, as a verb: "Save", not "OK". */
  title: string;
  /** Shown but not pressable, while the action can't run. */
  disabled?: boolean;
  /** `quiet` for a second choice beside a main one, `danger` for what can't be undone. */
  tone?: "normal" | "quiet" | "danger";
  onPress?: () => void;
};

/**
 * Starts an action. One main button per view; the rest are `quiet`.
 *
 * For moving to another page, use a link instead.
 */
export function Button({ title, disabled, tone = "normal", onPress }: ButtonProps) {
  return (
    <button type="button" className={`button ${tone}`} disabled={disabled} onClick={onPress}>
      {title}
    </button>
  );
}
