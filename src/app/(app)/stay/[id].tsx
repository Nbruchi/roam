import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, MapPin, Star, Users } from "lucide-react-native";
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadError } from "@/components/home/load-states";
import { Button, Icon, IconButton, Tag, Text } from "@/components/ui";
import { AMENITY_LABELS } from "@/data/amenities";
import { amenityTag } from "@/data/amenity-icons";
import { photoUrl } from "@/lib/sanity/image";
import { useStay } from "@/lib/sanity/hooks";

/** STUB: minimal stay detail until property-details.png gets its own plan. */
export default function StayDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: stay, isPending, error, retry } = useStay(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  useEffect(() => {
    if (error) console.warn("[stay] failed to load", id, error);
  }, [error, id]);

  if (isPending) {
    return (
      <View className="flex-1 bg-surface" accessibilityLabel="Loading stay">
        <View className="aspect-[4/3] w-full bg-surface-alt" />
        <View className="gap-3 px-5 pt-6">
          <View className="h-7 w-4/5 rounded-full bg-surface-alt" />
          <View className="h-5 w-2/5 rounded-full bg-surface-alt" />
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 justify-center bg-surface px-8">
        <LoadError onRetry={retry} />
        <Button title="Go back" variant="secondary" className="self-center" onPress={back} />
      </View>
    );
  }

  if (!stay) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-surface px-8">
        <Text variant="title" className="text-center">
          This stay isn&apos;t available
        </Text>
        <Text className="text-center">It may have been removed. Try another one.</Text>
        <Button title="Go back" variant="secondary" onPress={back} />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-surface" contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
      <View className="aspect-[4/3] w-full bg-surface-alt">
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
        <IconButton
          icon={ChevronLeft}
          label="Back"
          size="nav"
          variant="outline"
          onPress={back}
          className="absolute left-5"
          style={{ top: insets.top + 8 }}
        />
      </View>
      <View className="gap-5 px-5 pt-6">
        <View className="gap-2">
          <Text variant="heading">{stay.title}</Text>
          <View className="flex-row items-center gap-1.5">
            <Icon icon={MapPin} size={18} color="inkMuted" />
            <Text variant="caption">
              {stay.city}, {stay.state}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Icon icon={Star} size={18} color="primary" fill="primary" />
            <Text variant="label">{stay.rating.toFixed(1)}</Text>
            <Text variant="caption">({stay.reviewCount} reviews)</Text>
            <Text variant="caption"> · </Text>
            <Icon icon={Users} size={18} color="inkMuted" />
            <Text variant="caption">Up to {stay.maxGuests} guests</Text>
          </View>
        </View>
        <Text variant="title">
          ${stay.pricePerNight} <Text variant="caption">/ night</Text>
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {stay.highlights.map((h) => {
            const t = amenityTag(h);
            return <Tag key={h} title={t.label} icon={t.icon} variant="highlight" />;
          })}
        </View>
        <Text>{stay.description}</Text>
        <View className="gap-3">
          <Text variant="label">What this place offers</Text>
          <View className="flex-row flex-wrap gap-2">
            {stay.amenities.map((a) => (
              <Tag key={a} title={AMENITY_LABELS[a]} icon={amenityTag(a).icon} />
            ))}
            {stay.petsAllowed && <Tag title={AMENITY_LABELS.pets} icon={amenityTag("pets").icon} />}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
