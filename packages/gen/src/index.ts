import { kotlin } from "./kotlin";
import { swift } from "./swift";

/** Every generated file, by path from the repo root. */
export const generated = (): Record<string, string> => ({
  "clients/kotlin/case-android/src/main/kotlin/com/motuskit/casekit/CaseRPC.kt": kotlin(),
  "clients/swift/Sources/CaseKit/CaseRPC.swift": swift(),
});
