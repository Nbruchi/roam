import { View } from "react-native";

import { Text } from "@/components/ui";
import { cx } from "@/components/ui/cx";

/** A chat bubble: Roam's on the left in gray, the guest's on the right in lavender. */
export function Bubble({ from, text }: { from: "roam" | "guest"; text: string }) {
  return (
    <View
      className={cx(
        "max-w-[80%] rounded-xl px-4 py-3",
        from === "guest" ? "self-end bg-lavender" : "self-start bg-surface-alt",
      )}
    >
      <Text variant={from === "guest" ? "label" : "body"} className={from === "roam" ? "text-ink" : undefined}>
        {text}
      </Text>
    </View>
  );
}
