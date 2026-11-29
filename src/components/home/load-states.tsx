import { useState } from "react";
import { View } from "react-native";

import { Alert, Button, Text } from "@/components/ui";

/** Placeholder for a Home stay card while stays load. */
export function StayCardSkeleton() {
  return <View accessibilityElementsHidden className="aspect-[4/3] w-full rounded-xl bg-surface-alt" />;
}

/** Placeholder for a Search result row while results load. */
export function ListingSkeleton() {
  return (
    <View accessibilityElementsHidden className="flex-row gap-4">
      <View className="size-40 rounded-lg bg-surface-alt" />
      <View className="flex-1 gap-3 py-2">
        <View className="h-5 w-4/5 rounded-full bg-surface-alt" />
        <View className="h-4 w-3/5 rounded-full bg-surface-alt" />
        <View className="h-4 w-2/5 rounded-full bg-surface-alt" />
      </View>
    </View>
  );
}

/** Shown when stays fail to load. The cause is logged by the caller. */
export function LoadError({ onRetry, retrying }: { onRetry: () => void; retrying?: boolean }) {
  return (
    <View className="items-center gap-2 py-12" accessibilityLiveRegion="polite">
      <Text variant="title" className="text-center">
        Couldn&apos;t load stays
      </Text>
      <Text className="text-center">Check your connection and try again.</Text>
      <Button
        title={retrying ? "Trying again…" : "Try again"}
        variant="secondary"
        className="mt-4 self-center"
        disabled={retrying}
        onPress={onRetry}
      />
    </View>
  );
}

/** Shown over the list when a pull to refresh fails; the cards on screen are kept. Dismissible. */
export function RefreshFailed({ error }: { error?: Error }) {
  const [dismissed, setDismissed] = useState<Error>();
  if (!error || error === dismissed) return null;
  return (
    <Alert
      variant="error"
      message="Couldn't refresh. Showing what we had."
      onDismiss={() => setDismissed(error)}
      className="mb-1"
    />
  );
}
