const FILTERS = ["all", "open", "done"] as const;
export type Filter = (typeof FILTERS)[number];

type FilterBarProps = { filter: Filter; left: number; onPick?: (filter: Filter) => void };

export function FilterBar({ filter, left, onPick }: FilterBarProps) {
  return (
    <div className="filters">
      {FILTERS.map((f) => (
        <button key={f} type="button" aria-pressed={f === filter} onClick={() => onPick?.(f)}>
          {f}
        </button>
      ))}
      <small>{left} left</small>
    </div>
  );
}
