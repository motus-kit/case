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
      <Case still={still} />
      <Diff />
      <Loop still={still} />
      <Platforms {...(still ? { lit: 0 } : {})} />
      <Speed still={still} />
      <Terminal still={still} />
    </div>
  );
}
