import { View } from "react-native";

import { Text, Toggle } from "@/components/ui";

const LABEL = "Sign out of other devices";

/** Row on the password forms; its value goes to Clerk's `signOutOfOtherSessions`. */
export function SignOutOthersToggle({
  value,
  onValueChange,
  className,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  className?: string;
}) {
  return (
    <View className={`flex-row items-center justify-between gap-4 ${className ?? ""}`}>
      <View className="flex-1">
        <Text variant="label">{LABEL}</Text>
        <Text variant="caption">Anyone using your old password elsewhere is signed out.</Text>
      </View>
      <Toggle value={value} onValueChange={onValueChange} label={LABEL} />
    </View>
  );
}
