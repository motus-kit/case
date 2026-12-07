import { doc } from "@motus-kit/case";
import { Fields } from "../src/viewer/fields";
import { card } from "./fixtures";

/** The playground's props panel: a field for each kind of prop, as the page's side column shows it. */
function Panel(p: { edited?: boolean }) {
  const doc = p.edited ? { ...card, overrides: { default: { title: "Invite everyone" } } } : card;
  return (
    <div className="play" style={{ display: "block", borderRadius: 0 }}>
      <Fields doc={doc} variant="default" calls={[]} />
    </div>
  );
}

export default doc(Panel, {
  variants: { edited: { edited: true } },
  canvas: { width: 320 },
});
