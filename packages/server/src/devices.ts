import { Android } from "./android";
import type { Bitmap } from "./image";
import { simulators } from "./simulator";

export type Devices = {
  /** The device the app on the other end of this local port runs on. */
  find(port: number): Promise<string | undefined>;
  screen(device: string): Promise<Bitmap>;
  /** What the device is and runs, for holding shots against baselines from the same. */
  describe?(device: string): Promise<Record<string, string>>;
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
    reach: (port) => android.reach(port),
    close: () => android.close(),
  };
}
