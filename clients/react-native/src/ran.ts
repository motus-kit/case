// Which text of each file this app has run. transformer.js makes every module report it.
export type Files = Record<string, string>;

// A Fast Refresh reaches the screen 30 ms after its last module ran.
const QUIET_MS = 50;

const all: Files = (globalThis as { __case?: Files }).__case ?? {};
let changed: Files = {};
let timer: ReturnType<typeof setTimeout> | undefined;
const waiting: (() => void)[] = [];
let tell: (files: Files) => void = () => {};

function quiet(): void {
  timer = undefined;
  const files = changed;
  changed = {};
  tell(files);
  for (const f of waiting.splice(0)) f();
}

(globalThis as { __case?: Files }).__case = new Proxy(all, {
  set(to, file: string, sha: string) {
    to[file] = sha;
    changed[file] = sha;
    clearTimeout(timer);
    timer = setTimeout(quiet, QUIET_MS);
    return true;
  },
});

export const ran = {
  all: (): Files => ({ ...all }),
  /** Called with what ran, once nothing has for a moment. */
  onQuiet(f: (files: Files) => void): void {
    tell = f;
  },
  busy: (): boolean => timer !== undefined,
  quiet: (): Promise<void> => (timer ? new Promise((r) => waiting.push(r)) : Promise.resolve()),
};
