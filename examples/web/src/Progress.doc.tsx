import { doc } from "@motus-kit/case";
import { Progress } from "./Progress";

export default doc(Progress, {
  props: { label: "Uploading photos", percent: 64 },
  variants: { start: { label: "Waiting to upload", percent: 0 }, done: { label: "Uploaded", percent: 100 } },
});
