export type Task = {
  id: number;
  title: string;
  /** Any short text, like a weekday. */
  due?: string;
  done: boolean;
};

export function TaskRow({ title, due, done, onToggle }: Omit<Task, "id"> & { onToggle?: () => void }) {
  return (
    <li className="task" data-done={done || undefined}>
      <label>
        <input type="checkbox" checked={done} onChange={onToggle} />
        <span>{title}</span>
      </label>
      {due && <small>{due}</small>}
    </li>
  );
}
