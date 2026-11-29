import { Image } from "expo-image";
import { ChevronRight, MapPin, Star } from "lucide-react-native";
import { View } from "react-native";

import { Icon, PressableScale, Text } from "@/components/ui";
import { photoUrl } from "@/lib/sanity/image";
import type { StayCard as Stay } from "@/lib/sanity/types";
import { colors } from "@/theme";

/** Large photo card on Home (home.png): rating pill, scrimmed location and title, chevron. */
export function StayCard({ stay, onPress }: { stay: Stay; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityLabel={`${stay.title}, ${stay.city}, ${stay.state}, rated ${stay.rating}`}
      accessibilityHint="Opens the stay"
      onPress={onPress}
      innerClassName="aspect-[4/3] w-full overflow-hidden rounded-xl bg-surface-alt"
    >
      {stay.photo && (
        <Image
          source={{ uri: photoUrl(stay.photo, 1200, 900) }}
          placeholder={stay.photo.asset.metadata?.lqip ? { uri: stay.photo.asset.metadata.lqip } : undefined}
          accessibilityLabel={stay.photo.alt}
          contentFit="cover"
          transition={200}
          style={{ flex: 1 }}
        />
      )}
      <View
        pointerEvents="none"
        className="absolute inset-x-0 bottom-0 h-[55%]"
        style={{ experimental_backgroundImage: `linear-gradient(to bottom, transparent, ${colors.cardScrim})` }}
      />
      <View className="absolute right-4 top-4 h-11 flex-row items-center gap-1.5 rounded-full bg-surface px-3.5">
        <Icon icon={Star} size={18} fill="ink" />
        <Text className="font-jakarta-bold text-title text-ink">{stay.rating.toFixed(1)}</Text>
      </View>
      <View className="absolute inset-x-5 bottom-5 flex-row items-end justify-between gap-3">
        <View className="max-w-[70%] gap-1">
          <View className="flex-row items-center gap-1.5">
            <Icon icon={MapPin} size={18} color="white" />
            <Text numberOfLines={1} className="font-jakarta-medium text-body text-white">
              {stay.city}, {stay.state}
            </Text>
          </View>
          <Text numberOfLines={2} className="font-jakarta-bold text-heading text-white">
            {stay.title}
          </Text>
        </View>
        <View className="size-14 items-center justify-center rounded-full bg-surface">
          <Icon icon={ChevronRight} size={26} />
        </View>
      </View>
    </PressableScale>
  );
}
