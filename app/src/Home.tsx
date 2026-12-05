import { Case } from "./Case";
import { Diff } from "./Diff";
import { Loop } from "./Loop";
import { Platforms } from "./Platforms";
import { Speed } from "./Speed";
import { Terminal } from "./Terminal";

export type HomeProps = {
  /** Holds every animation on its first frame, for shots. */
  still?: boolean;
};

/** The site's front page, `home` in its config: the tour, top to bottom, sides alternating. */
export function Home({ still = false }: HomeProps) {
  return (
    <div style={{ display: "grid", gap: 72 }}>
      <Case words still={still} />
      <Diff words {...(still ? { view: "Now" as const } : {})} />
      <Loop words still={still} />
      <Platforms words {...(still ? { lit: 0 } : {})} />
      <Speed words still={still} />
      <Terminal words still={still} />
    </div>
  );
}
