import { useState } from "react";
import { AddTask } from "./AddTask";
import { EmptyState } from "./EmptyState";
import { type Filter, FilterBar } from "./FilterBar";
import { type Task, TaskRow } from "./TaskRow";

/** The whole app. Its state starts from `tasks` and lives here. */
export function App({ tasks: first }: { tasks: Task[] }) {
  const [tasks, set] = useState(first);
  const [filter, pick] = useState<Filter>("all");
  const shown = tasks.filter((t) => filter === "all" || t.done === (filter === "done"));
  const add = (title: string) =>
    set([...tasks, { id: Math.max(0, ...tasks.map((t) => t.id)) + 1, title, done: false }]);
  const toggle = (id: number) => set(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  return (
    <main className="app">
      <h1>Errands</h1>
      <AddTask onAdd={add} />
      <FilterBar filter={filter} left={tasks.filter((t) => !t.done).length} onPick={pick} />
      {shown.length ? (
        <ul>
          {shown.map((t) => (
            <TaskRow key={t.id} {...t} onToggle={() => toggle(t.id)} />
          ))}
        </ul>
      ) : (
        <EmptyState
          title="Nothing here"
          hint={filter === "done" ? "Tick one off." : "Add an errand above."}
        />
      )}
    </main>
  );
}
