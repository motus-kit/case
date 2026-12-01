import { action, doc } from "@motus-kit/case";
import { Button } from "./Button";
import { Card } from "./Card";

export default doc(Card, {
  props: { title: "Run saved", body: "12.4 km in 1 h 4 min. Share it with your club?" },
  slots: {
    footer: {
      "Two buttons": () => (
        <>
          <Button title="Later" tone="quiet" onPress={action("later")} />
          <Button title="Share" onPress={action("share")} />
        </>
      ),
      "One button": () => <Button title="Share" onPress={action("share")} />,
    },
  },
  variants: {
    long: { body: "Your club sees the route, your pace and the photos you took on the way. ".repeat(3) },
  },
  canvas: { width: 340 },
});
