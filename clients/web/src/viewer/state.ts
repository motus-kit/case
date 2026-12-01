// Everything the viewer knows: from the server over RPC, or from files in a static build.
import type { DocInfo, Infer, Json, Manifest, RenderError, Shot } from "@motus-kit/case";
import { useSyncExternalStore } from "react";
import { connect, type Remote } from "../socket";

export type Info = Infer<typeof DocInfo>;
export type ShotData = Infer<typeof Shot>;
type Thrown = Infer<typeof RenderError>;
export type Props = Record<string, Json>;
export type State = {
  docs?: Info[];
  manifest?: Infer<typeof Manifest>;
  shots: ShotData[];
  /** Captures in flight: a ref, or "*" for every doc, each with the targets asked for. */
  busy: { refs: string[]; targets?: string[] | undefined }[];
  online: boolean;
  error?: string;
};

let state: State = { shots: [], busy: [], online: false };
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

/** Fast, then again with types, which need the type checker: descriptions and the API table. */
async function docs(): Promise<void> {
  if (!peer) return;
  put({ docs: await peer.call("docs.list", { props: true }) });
  const typed = await peer.call("docs.list", { props: true, types: true }).catch(() => undefined);
  if (typed) put({ docs: typed });
}

async function reload(): Promise<string> {
  const manifest = await file<NonNullable<State["manifest"]>>("./manifest.json");
  put({ manifest });
  return manifest.rev;
}

export async function refreshShots(): Promise<void> {
  if (peer) put({ shots: await peer.call("shots.list", {}) });
}

/** Set (or with no props, reset) the overrides of one variant. */
export function setProps(ref: { id: string; variant: string }, props?: Props): void {
  if (!props) {
    if (peer) guard(peer.call("props.set", { ref, reset: true }));
    else applied(ref, {});
  } else guard(trySetProps(ref, props));
}

/** Set overrides, and say what the server refused. */
export async function trySetProps(ref: { id: string; variant: string }, props: Props): Promise<void> {
  if (peer) await peer.call("props.set", { ref, props });
  else applied(ref, { ...overridesOf(ref), ...props });
}

function overridesOf(ref: { id: string; variant: string }): Props {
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

/** No refs means every doc; no targets means every platform the docs name. */
export async function shoot(refs: string[], targets?: string[]): Promise<void> {
  const q = { refs, ...(refs.length ? {} : { all: true }), ...(targets ? { targets } : {}) };
  const job = { refs: refs.length ? refs : ["*"], targets };
  put({ busy: [...state.busy, job] });
  const done = peer?.call("shot.capture", q, 120_000);
  try {
    await done;
  } catch (e) {
    put({ error: (e as Error).message });
    throw e;
  } finally {
    put({ busy: state.busy.filter((j) => j !== job) });
  }
}

export function dismiss(): void {
  const { error: _, ...rest } = state;
  state = rest as State;
  for (const f of subs) f();
}

/** Whether this shot is being taken again. */
export const capturing = (busy: State["busy"], s: ShotData): boolean =>
  busy.some(
    (j) => (j.refs.includes("*") || j.refs.includes(s.ref)) && (!j.targets || j.targets.includes(s.target)),
  );

/** Makes captures the new baselines. No refs means every changed one. A device of "" means none. */
export async function accept(refs: string[], targets?: string[], device?: string): Promise<void> {
  try {
    await peer?.call("shots.accept", {
      refs,
      ...(targets ? { targets } : {}),
      ...(device === undefined ? {} : { devices: [device] }),
    });
  } catch (e) {
    put({ error: (e as Error).message });
    throw e;
  } finally {
    await refreshShots();
  }
}

/** With source positions, where a server can map them. */
export const explain = async (error: Thrown): Promise<Thrown> =>
  (await peer?.call("error.explain", { error }).catch(() => undefined)) ?? error;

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
    },
    {
      rev: reload,
      open(p) {
        peer = p;
        const { error: _, ...rest } = state;
        state = rest as State;
        put({ online: true });
        guard(Promise.all([docs(), refreshShots()]));
      },
      close: () => put({ online: false }),
    },
  );
}

export const docHref = (id: string, variant?: string): string =>
  `#/c/${encodeURIComponent(id)}${variant ? `/${encodeURIComponent(variant)}` : ""}`;
export const shotSrc = (s: ShotData, path = s.path): string =>
  `/shots/${(path ?? "").split("/").map(encodeURIComponent).join("/")}?${s.sha ?? ""}`;
