import { doc } from "@motus-kit/case";
import { App } from "./App";

export default doc(App, {
  canvas: { width: 390, align: "start" },
  props: {
    tasks: [
      { id: 1, title: "Return the library books", due: "Today", done: false },
      { id: 2, title: "Post Sam's parcel", done: true },
    ],
  },
  variants: { empty: { tasks: [] } },
});
