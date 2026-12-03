// A doc as an element: its props, variant and the app's provider around it.
import { type Doc, type Json, revive, slotProps } from "@motus-kit/case";
import { Component, type ComponentType, createElement, type ReactNode } from "react";

export type Props = Record<string, Json>;
export type Failure = { e: Error; componentStack?: string };

/** Asked for at call time: the registry is written again when docs come and go. */
export const registry = () =>
  require("@motus-kit/case/registry") as typeof import("@motus-kit/case/registry");

export function load(id: string): Doc {
  const load = registry().docs[id];
  if (!load) throw new Error(`no doc ${id} in this app; it may still be reloading`);
  return load().default;
}

function propsOf(doc: Doc, variant?: string, overrides?: Props): Record<string, unknown> {
  const slots = (doc.slots ?? {}) as Record<string, unknown>;
  return {
    ...doc.props,
    ...slotProps(slots),
    ...(variant && variant !== "default" ? doc.variants?.[variant] : {}),
    ...Object.fromEntries(Object.entries(overrides ?? {}).map(([k, v]) => [k, revive(v, slots[k])])),
  };
}

export function element(doc: Doc, variant?: string, props?: Props): ReactNode {
  const Provider = registry().provider?.();
  const comp = createElement(doc.component as ComponentType<object>, propsOf(doc, variant, props));
  return Provider ? createElement(Provider, null, comp) : comp;
}

export class Boundary extends Component<{
  onError(f: Failure): void;
  children?: ReactNode;
  fallback?: ReactNode;
}> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(e: Error, info: { componentStack?: string | null }) {
    this.props.onError({ e, componentStack: info.componentStack ?? "" });
  }
  override render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
