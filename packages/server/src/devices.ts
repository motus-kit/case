// The simulators, emulators and phones apps run on.
import { Android } from "./android";
import type { Bitmap } from "./image";
import { simulators } from "./simulator";

export type Devices = {
  /** The device the app on the other end of this local port runs on. */
  find(port: number): Promise<string | undefined>;
  /** Its whole screen. */
  screen(device: string): Promise<Bitmap>;
  /** Lets apps on Android devices reach this port, now and on devices that appear later. */
  reach?(port: number): void;
  close?(): void;
};

const UDID = /^[0-9A-F-]{36}$/;

export function localDevices(): Devices {
  const android = new Android();
  return {
    find: simulators.find,
    screen: (device) => (UDID.test(device) ? simulators : android).screen(device),
    reach: (port) => android.reach(port),
    close: () => android.close(),
  };
}
