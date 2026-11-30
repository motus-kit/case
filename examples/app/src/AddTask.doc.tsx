import { action, doc } from "@motus-kit/case";
import { AddTask } from "./AddTask";

export default doc(AddTask, { canvas: { width: 340 }, props: { onAdd: action("onAdd") } });
