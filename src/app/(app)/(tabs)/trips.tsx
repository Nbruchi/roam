import { CalendarDays } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, Text } from "@/components/ui";

/** Empty until booking exists. */
export default function Trips() {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-surface px-5" style={{ paddingTop: insets.top + 24 }}>
      <Text variant="heading">Trips</Text>
      <View className="flex-1 items-center justify-center gap-3 pb-24">
        <View className="size-16 items-center justify-center rounded-full bg-surface-alt">
          <Icon icon={CalendarDays} size={28} />
        </View>
        <Text variant="title">No trips yet</Text>
        <Text className="text-center">Stays you book will show up here.</Text>
      </View>
    </View>
  );
}
