import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { View } from "react-native";

import { IconButton, Text } from "@/components/ui";

/** Back button and title for the profile sub-screens (pushed over the tabs). */
export function ScreenHeader({ title }: { title: string }) {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/profile"));
  return (
    <View className="flex-row items-center gap-4">
      <IconButton icon={ChevronLeft} label="Back" variant="outline" size="nav" onPress={back} />
      <Text variant="heading" className="flex-1" numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
