import { Heart, MapPin, Star } from "lucide-react-native";
import { Image } from "expo-image";
import { View, Pressable } from "react-native";

import { cx } from "./cx";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { Tag } from "./tag";
import { Text } from "./text";
import type { LucideIcon } from "lucide-react-native";

/** Search result row (search.png): photo left, heart top-right of the text column. */
export function ListingCard({
  title,
  location,
  rating,
  reviews,
  pricePerNight,
  imageUrl,
  placeholder,
  amenities,
  saved,
  onToggleSaved,
  onPress,
  className,
}: {
  title: string;
  location: string;
  rating: number;
  reviews: number;
  pricePerNight: number;
  imageUrl?: string;
  /** Tiny blurred preview (data URI) shown while the photo loads. */
  placeholder?: string;
  amenities: { label: string; icon: LucideIcon }[];
  saved?: boolean;
  /** The heart only renders when this is provided. */
  onToggleSaved?: () => void;
  onPress?: () => void;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${location}, $${pricePerNight} per night`}
      onPress={onPress}
      className={cx("flex-row gap-4 rounded-xl bg-surface active:opacity-90", className)}
    >
      <View className="size-40 overflow-hidden rounded-lg bg-surface-alt">
        {imageUrl && (
          <Image
            source={{ uri: imageUrl }}
            placeholder={placeholder ? { uri: placeholder } : undefined}
            contentFit="cover"
            transition={200}
            style={{ flex: 1 }}
          />
        )}
      </View>
      <View className="flex-1 justify-between gap-2">
        <View className="gap-1">
          <View className="flex-row items-start gap-2">
            <Text variant="title" numberOfLines={2} className="flex-1">
              {title}
            </Text>
            {onToggleSaved && (
              <IconButton
                icon={Heart}
                label={saved ? "Remove from saved" : "Save stay"}
                size="nav"
                bordered={false}
                fill={saved ? "danger" : undefined}
                iconColor={saved ? "danger" : "ink"}
                onPress={onToggleSaved}
                accessibilityState={{ selected: !!saved }}
              />
            )}
          </View>
          <View className="flex-row items-center gap-1">
            <Icon icon={MapPin} size={16} color="inkMuted" />
            <Text variant="caption" numberOfLines={1} className="flex-1">
              {location}
            </Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Icon icon={Star} size={16} color="primary" fill="primary" />
            <Text variant="label">{rating.toFixed(1)}</Text>
            <Text variant="caption">({reviews})</Text>
          </View>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {amenities.map((a) => (
            <Tag key={a.label} title={a.label} icon={a.icon} />
          ))}
        </View>
        <Text variant="title">
          ${pricePerNight} <Text variant="caption">/ night</Text>
        </Text>
      </View>
    </Pressable>
  );
}
