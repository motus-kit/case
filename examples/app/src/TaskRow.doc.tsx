import { action, doc } from "@motus-kit/case";
import { TaskRow } from "./TaskRow";

export default doc(TaskRow, {
  canvas: { width: 340 },
  props: { title: "Return the library books", done: false, onToggle: action("onToggle") },
  variants: {
    done: { done: true },
    due: { due: "Today" },
    long: { title: "Ask the landlord about the boiler, the gate and the second set of keys", due: "Friday" },
  },
});
