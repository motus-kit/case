// Everything the viewer knows: from the server over RPC, or from files in a static build.
import type { DocInfo, Infer, Json, LogLine, Manifest, Shot, Status } from "@motus-kit/case";
import { useSyncExternalStore } from "react";
import { connect, type Remote } from "../socket";

export type Info = Infer<typeof DocInfo>;
export type ShotData = Infer<typeof Shot>;
export type Line = Infer<typeof LogLine>;
export type Props = Record<string, Json>;
export type State = {
  docs?: Info[];
  manifest?: Infer<typeof Manifest>;
  shots: ShotData[];
  logs: Line[];
  status?: Infer<typeof Status>;
  online: boolean;
  error?: string;
};

let state: State = { shots: [], logs: [], online: false };
let peer: Remote | undefined;
const subs = new Set<() => void>();

function put(next: Partial<State>): void {
  state = { ...state, ...next };
  for (const f of subs) f();
}

export const useStore = (): State =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );

const file = async <T>(name: string): Promise<T> =>
  (await (await fetch(name, { cache: "no-store" })).json()) as T;
const guard = (p: Promise<unknown>): void => {
  p.catch((e: Error) => put({ error: e.message }));
};

async function docs(): Promise<void> {
  if (peer) put({ docs: await peer.call("docs.list", { props: true }) });
}

async function reload(): Promise<string> {
  const manifest = await file<NonNullable<State["manifest"]>>("./manifest.json");
  put({ manifest });
  return manifest.rev;
}

export async function refreshStatus(): Promise<void> {
  if (peer) put({ status: await peer.call("server.status", {}) });
}

export async function refreshShots(): Promise<void> {
  if (peer) put({ shots: await peer.call("shots.list", {}) });
}

/** Set (or with no props, reset) the overrides of one variant. */
export function setProps(ref: { id: string; variant: string }, props?: Props): void {
  if (peer) guard(peer.call("props.set", { ref, ...(props ? { props } : { reset: true }) }));
  else applied(ref, props ? { ...overridesOf(ref), ...props } : {});
}

export function overridesOf(ref: { id: string; variant: string }): Props {
  return state.docs?.find((d) => d.id === ref.id)?.overrides?.[ref.variant] ?? {};
}

function applied(ref: { id: string; variant?: string | undefined }, props: Props): void {
  const variant = ref.variant ?? "default";
  const change = (d: Info): Info => {
    const { [variant]: _, ...rest } = d.overrides ?? {};
    return { ...d, overrides: Object.keys(props).length ? { ...rest, [variant]: props } : rest };
  };
  put({ docs: (state.docs ?? []).map((d) => (d.id === ref.id ? change(d) : d)) });
}

export const shoot = (refs: string[]): void => {
  if (peer) guard(peer.call("shot.capture", refs.length ? { refs } : { refs, all: true }, 120_000));
};

export function reportAction(id: string, name: string, args: Json[]): void {
  peer?.notify("client.action", { ref: { id }, name, args });
}

export async function startStore(): Promise<void> {
  await reload();
  if (state.manifest?.static) return put({ docs: await file<Info[]>("./docs.json"), online: true });
  connect(
    "viewer",
    {
      render: () => {
        throw new Error("a viewer does not render on request");
      },
      reload: () =>
        guard(
          reload().then((rev) => {
            peer?.notify("client.reloaded", { rev });
            return docs();
          }),
        ),
      show: ({ ref }) => {
        location.hash = docHref(ref.id, ref.variant);
      },
      "docs.changed": () => guard(docs()),
      "props.changed": ({ ref, props }) => applied(ref, props),
      "shot.done": () => guard(refreshShots()),
      log: ({ line }) => put({ logs: [...state.logs, line].slice(-500) }),
    },
    {
      rev: reload,
      open(p) {
        peer = p;
        const { error: _, ...rest } = state;
        state = rest as State;
        put({ online: true });
        guard(Promise.all([docs(), refreshShots(), refreshStatus()]));
        guard(p.call("logs.list", { limit: 200 }).then((logs) => put({ logs })));
      },
      close: () => put({ online: false }),
    },
  );
}

export const docHref = (id: string, variant?: string): string =>
  `#/c/${encodeURIComponent(id)}${variant ? `/${encodeURIComponent(variant)}` : ""}`;
export const shotSrc = (s: ShotData): string =>
  `/shots/${(s.path ?? "").split("/shots/").at(-1)}?${s.sha ?? ""}`;
