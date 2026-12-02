import { useRouter } from "expo-router";
import { useEffect } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import Animated, { Easing, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListingSkeleton, LoadError, RefreshFailed } from "@/components/home/load-states";
import { ScreenHeader } from "@/components/profile/screen-header";
import { Button, ListingCard, Text } from "@/components/ui";
import { amenityTag } from "@/data/amenity-icons";
import { useSavedStays } from "@/lib/saved/saved-provider";
import { useSavedStayCards } from "@/lib/sanity/hooks";
import { photoUrl } from "@/lib/sanity/image";
import { colors } from "@/theme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ROW_OUT = FadeOut.duration(150).reduceMotion(ReduceMotion.System);
const REFLOW = LinearTransition.duration(200).easing(EASE_OUT).reduceMotion(ReduceMotion.System);

/** The guest's saved stays, newest first. Unsaving removes the row. */
export default function Saved() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { ids, saved, toggleSaved, unsynced } = useSavedStays();
  const { data, isPending, error, refreshing, refresh, retry, refreshError } = useSavedStayCards(ids);

  useEffect(() => {
    if (error) console.warn("[saved] failed to load stays", error);
  }, [error]);

  // Rows follow the saved list at once, so an unsaved stay leaves before the next fetch returns.
  const stays = (data ?? []).filter((stay) => saved.has(stay.id));
  const empty = ids.length === 0 || (!!data && !isPending && stays.length === 0);

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerClassName="gap-4 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }}
      refreshControl={
        ids.length > 0 ? (
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.inkMuted} />
        ) : undefined
      }
    >
      <ScreenHeader title="Saved" />

      {unsynced && <Text variant="caption">Couldn&apos;t sync your saved stays. We&apos;ll keep trying.</Text>}
      <View className="empty:hidden">
        <RefreshFailed error={refreshError} />
      </View>

      {empty ? (
        <View className="items-center gap-2 py-12">
          <Text variant="title" className="text-center">
            No saved stays yet
          </Text>
          <Text className="text-center">Tap the heart on any stay to keep it here.</Text>
          <Button title="Explore stays" className="mt-4 self-center" onPress={() => router.navigate("/home")} />
        </View>
      ) : isPending ? (
        <View className="gap-4" accessibilityLabel="Loading saved stays">
          {[0, 1, 2].map((i) => (
            <ListingSkeleton key={i} />
          ))}
        </View>
      ) : error && stays.length === 0 ? (
        <LoadError onRetry={retry} />
      ) : (
        stays.map((stay) => (
          <Animated.View key={stay.id} exiting={ROW_OUT} layout={REFLOW}>
            <ListingCard
              title={stay.title}
              location={`${stay.city}, ${stay.state}`}
              rating={stay.rating}
              reviews={stay.reviewCount}
              pricePerNight={stay.pricePerNight}
              imageUrl={stay.photo ? photoUrl(stay.photo, 480, 480) : undefined}
              placeholder={stay.photo?.asset.metadata?.lqip}
              amenities={stay.highlights.slice(0, 2).map(amenityTag)}
              saved
              onToggleSaved={() => toggleSaved(stay.id)}
              onPress={() => router.push({ pathname: "/stay/[id]", params: { id: stay.id, source: "saved" } })}
            />
          </Animated.View>
        ))
      )}
    </ScrollView>
  );
}
