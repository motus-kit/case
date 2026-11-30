import { useState } from "react";

/** Hands over a trimmed, non-empty title, then clears itself. */
export function AddTask({ placeholder = "Add an errand", onAdd }: AddTaskProps) {
  const [title, set] = useState("");
  return (
    <form
      className="add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd?.(title.trim());
        set("");
      }}
    >
      <input
        aria-label="New errand"
        placeholder={placeholder}
        value={title}
        onChange={(e) => set(e.target.value)}
      />
      <button type="submit">Add</button>
    </form>
  );
}

type AddTaskProps = { placeholder?: string; onAdd?: (title: string) => void };
