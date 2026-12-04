// Links, NavLinks and Forms need a router. One memory router renders whatever doc is open,
// so clicking a link in the viewer moves the router, not the page.
import { createContext, type ReactNode, use } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import "./src/app.css";

const Doc = createContext<ReactNode>(null);
const router = createMemoryRouter([{ path: "*", Component: () => use(Doc), action: () => null }]);

export default function Provider({ children }: { children: ReactNode }) {
  return (
    <Doc value={children}>
      <RouterProvider router={router} />
    </Doc>
  );
}
