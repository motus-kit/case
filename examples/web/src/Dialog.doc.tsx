import { doc } from "@motus-kit/case";
import { Dialog } from "./Dialog";

export default doc(Dialog, { props: { title: "Discard draft?", body: "You will lose what you wrote." } });
