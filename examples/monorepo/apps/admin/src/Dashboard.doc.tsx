import { doc } from "@motus-kit/case";
import { Dashboard, type Report } from "./Dashboard";

const week: Report = {
  orders: 1284,
  revenue: 48210,
  refunds: 37,
  change: 12,
  daily: [140, 162, 155, 190, 214, 198, 225],
};

export default doc(Dashboard, {
  canvas: { width: 552 },
  props: { report: Promise.resolve(week) },
  variants: {
    loading: { report: new Promise<Report>(() => {}) },
    slowWeek: {
      report: Promise.resolve({ ...week, orders: 402, change: -31, daily: [90, 70, 64, 58, 61, 49, 52] }),
    },
  },
});
