import { Button } from "../../../packages/ui/src/Button";

/** The top of the shop's home page. */
export function Hero({ title, offer, onShop }: { title: string; offer?: string; onShop?: () => void }) {
  return (
    <section style={{ padding: 24, background: "#fffaf5", borderRadius: 16 }}>
      {offer && <p style={{ margin: 0, color: "#b4380f", fontWeight: 600 }}>{offer}</p>}
      <h1 style={{ margin: "4px 0 16px", fontSize: 28, lineHeight: 1.15, color: "#2a1a12" }}>{title}</h1>
      <Button onClick={onShop}>Shop the range</Button>
    </section>
  );
}
