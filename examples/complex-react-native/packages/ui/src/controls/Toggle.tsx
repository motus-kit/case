import { Host, Toggle as SwiftToggle } from "@expo/ui/swift-ui";

export type ToggleProps = {
  label: string;
  value: boolean;
  onChange?: (value: boolean) => void;
};

/** The system switch, drawn by SwiftUI. iOS only: there is no web version. */
export function Toggle({ label, value, onChange }: ToggleProps) {
  return (
    <Host matchContents>
      <SwiftToggle label={label} isOn={value} onIsOnChange={onChange} />
    </Host>
  );
}
