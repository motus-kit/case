import type { ReactNode } from "react";
import { NavLink } from "react-router";

/** The shop's frame: a header with the cart, and the page below it. */
export function Layout({
  cart,
  busy = false,
  children,
}: {
  cart: number;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="layout" aria-busy={busy}>
      <header>
        <NavLink to="/" className="brand">
          Fernery
        </NavLink>
        <span className="cart">{cart === 0 ? "Cart empty" : `Cart (${cart})`}</span>
      </header>
      <main className={busy ? "busy" : undefined}>{children}</main>
    </div>
  );
}
