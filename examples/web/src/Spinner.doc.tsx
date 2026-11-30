import { doc } from "@motus-kit/case";
import { Spinner } from "./Spinner";

export default doc(Spinner, {
  props: { label: "Loading", size: 24, speed: 0.8 },
  variants: { large: { label: "Syncing photos", size: 48 }, slow: { label: "Waiting", speed: 2.4 } },
});
