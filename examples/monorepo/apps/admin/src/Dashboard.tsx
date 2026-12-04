import { Suspense, use } from "react";
import { Sparkline } from "../../../packages/ui/src/Sparkline";
import { Stat } from "../../../packages/ui/src/Stat";

export type Report = { orders: number; revenue: number; refunds: number; change: number; daily: number[] };

function Body({ report }: { report: Promise<Report> }) {
  const r = use(report);
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        <Stat label="Orders" value={r.orders.toLocaleString("en-GB")} change={r.change} />
        <Stat label="Revenue" value={`£${(r.revenue / 1000).toFixed(1)}k`} />
        <Stat label="Refunds" value={String(r.refunds)} />
      </div>
      <Sparkline points={r.daily} width={520} />
    </>
  );
}

/** The week at a glance. `report` is a promise: the page shows a placeholder until it settles. */
export function Dashboard({ report }: { report: Promise<Report> }) {
  return (
    <section style={{ display: "grid", gap: 12, color: "#eef1f7" }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>This week</h2>
      <Suspense fallback={<p style={{ color: "#98a0b3" }}>Loading the report…</p>}>
        <Body report={report} />
      </Suspense>
    </section>
  );
}
