import { doc } from "@motus-kit/case";
import { Button } from "./Button";
import { Card } from "./Card";

export default doc(Card, {
  props: { title: "Invite team", body: "Two seats left on this plan." },
  slots: {
    footer: {
      "Two buttons": () => (
        <>
          <Button title="Later" tone="quiet" />
          <Button title="Invite" />
        </>
      ),
      "One button": () => <Button title="Invite" />,
    },
  },
  variants: { long: { body: "Anyone you invite can see every project in this workspace. ".repeat(4) } },
  canvas: { width: 320 },
});
