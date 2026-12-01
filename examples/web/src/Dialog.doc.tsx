import { doc } from "@motus-kit/case";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export default doc(Dialog, {
  props: { title: "Discard draft?", body: "You will lose what you wrote." },
  slots: {
    actions: {
      "Keep or discard": () => (
        <>
          <Button title="Keep" tone="quiet" />
          <Button title="Discard" tone="danger" />
        </>
      ),
      "Discard only": () => <Button title="Discard" tone="danger" />,
    },
  },
  variants: { "no body": { body: undefined } },
});
