import { doc } from "@motus-kit/case";
import { Dashboard, type Report } from "./Dashboard";

const week: Report = {
  orders: 1284,
  revenue: 48210,
  refunds: 37,
  change: 12,
  daily: [140, 162, 155, 190, 214, 198, 225],
};

/** A promise React reads at once: `use` skips the fallback for one marked fulfilled. */
const ready = <T,>(value: T): Promise<T> =>
  Object.assign(Promise.resolve(value), { status: "fulfilled", value });

export default doc(Dashboard, {
  canvas: { width: 552 },
  props: { report: ready(week) },
  variants: {
    loading: { report: new Promise<Report>(() => {}) },
    slowWeek: { report: ready({ ...week, orders: 402, change: -31, daily: [90, 70, 64, 58, 61, 49, 52] }) },
  },
});
