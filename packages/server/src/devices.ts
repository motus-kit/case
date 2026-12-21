import { Android } from "./android";
import type { Bitmap } from "./image";
import type { Log } from "./log";
import { simulators } from "./simulator";

export type Devices = {
  /** The device the app on the other end of this local port runs on. */
  find(port: number): Promise<string | undefined>;
  screen(device: string): Promise<Bitmap>;
  /** What the device is and runs, for holding shots against baselines from the same. */
  describe?(device: string): Promise<Record<string, string>>;
  /** Launches the app that crashed on the device again. False when it can't. */
  relaunch?(device: string): Promise<boolean>;
  /** Lets apps on Android devices reach this port, now and on devices that appear later. */
  reach?(port: number): void;
  close?(): void;
};

const UDID = /^[0-9A-F-]{36}$/;

export function localDevices(): Devices {
  const android = new Android();
  const described = new Map<string, Promise<Record<string, string>>>();
  return {
    find: simulators.find,
    screen: (device) => (UDID.test(device) ? simulators : android).screen(device),
    describe: (device) => {
      const e = described.get(device) ?? (UDID.test(device) ? simulators : android).describe(device);
      described.set(device, e);
      return e;
    },
    relaunch: async (device) => UDID.test(device) && simulators.relaunch(device),
    reach: (port) => android.reach(port),
    close: () => android.close(),
  };
}

/** A device's name as simctl or adb lists it, else its id: what `--device` matches. */
export async function named(
  devices: Devices,
  app: { id: string; device?: string | undefined },
): Promise<string> {
  if (!app.device) return app.id;
  const e = await (devices.describe?.(app.device).catch(() => ({})) ?? {});
  return (e as Record<string, string>).device ?? app.device;
}

/** How long an app launched again after a crash has to come back. */
const RELAUNCH_MS = 30000;

/** Apps launched again after they crashed: once per device, until the app is back. */
export class Relaunch {
  #at = new Map<string, number>();
  constructor(
    private readonly devices: Devices,
    private readonly log: Log,
  ) {}

  async once(device: string): Promise<boolean> {
    if (this.#at.has(device)) return false;
    this.#at.set(device, Date.now());
    const ok = await (this.devices.relaunch?.(device).catch(() => false) ?? false);
    if (!ok) this.#at.set(device, 0);
    this.log.warn("device", ok ? `launched the app on ${device} again` : `can't launch the app on ${device}`);
    return ok;
  }

  /** Until when to wait for the app on the device, or on any, to come back. */
  until(device?: string): number {
    const at = device === undefined ? Math.max(0, ...this.#at.values()) : this.#at.get(device);
    return (at || -RELAUNCH_MS) + RELAUNCH_MS;
  }

  /** An app on the device: one that started since it was launched again is back. */
  seen<T extends { since: number }>(device: string, app: T): T {
    if (app.since >= (this.#at.get(device) ?? Infinity)) this.#at.delete(device);
    return app;
  }
}
