import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./app.css";

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <App
      tasks={[
        { id: 1, title: "Return the library books", due: "Today", done: false },
        { id: 2, title: "Book the dentist", due: "Friday", done: false },
        { id: 3, title: "Post Sam's parcel", done: true },
      ]}
    />,
  );
