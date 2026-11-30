import { doc } from "@motus-kit/case";
import { Progress } from "./Progress";

export default doc(Progress, {
  props: { label: "Uploading photos", percent: 64 },
  variants: { done: { label: "Uploaded", percent: 100 } },
});
