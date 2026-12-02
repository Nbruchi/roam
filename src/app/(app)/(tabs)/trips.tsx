import { useFocusEffect, useRouter } from "expo-router";
import { Image } from "expo-image";
import { CalendarDays } from "lucide-react-native";
import { useCallback } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import Animated, { Easing, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadError } from "@/components/home/load-states";
import { Icon, PressableScale, Tag, Text } from "@/components/ui";
import type { BookingSummary } from "@/lib/booking/api";
import { useBookings } from "@/lib/booking/hooks";
import { isoDay, todayDay } from "@/lib/booking/rules";
import { formatCents } from "@/lib/booking/total";
import { useSavedStayCards } from "@/lib/sanity/hooks";
import { photoUrl } from "@/lib/sanity/image";
import type { StayCard } from "@/lib/sanity/types";
import { colors } from "@/theme";

const REFLOW = LinearTransition.duration(200).easing(Easing.bezier(0.23, 1, 0.32, 1)).reduceMotion(ReduceMotion.System);

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function TripCard({ trip, card, onPress }: { trip: BookingSummary; card?: StayCard; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityLabel={`${trip.stayTitle}, ${shortDate(trip.checkIn)} to ${shortDate(trip.checkOut)}`}
      onPress={onPress}
      innerClassName="flex-row gap-4 rounded-lg border border-line bg-surface p-3"
    >
      <View className="size-20 overflow-hidden rounded-md bg-surface-alt">
        {card?.photo && (
          <Image
            source={{ uri: photoUrl(card.photo, 160, 160) }}
            placeholder={card.photo.asset?.metadata?.lqip ? { uri: card.photo.asset.metadata.lqip } : undefined}
            accessibilityLabel={card.photo.alt ?? trip.stayTitle}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
          />
        )}
      </View>
      <View className="flex-1 justify-center gap-1">
        <Text variant="label" numberOfLines={1}>
          {trip.stayTitle}
        </Text>
        <Text variant="caption">
          {shortDate(trip.checkIn)} – {shortDate(trip.checkOut)}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text variant="caption">
            {trip.guests} {trip.guests === 1 ? "guest" : "guests"} · {formatCents(trip.totalCents)}
          </Text>
          {trip.status === "capturing" && <Tag title="Confirming" variant="info" />}
        </View>
      </View>
    </PressableScale>
  );
}

/** The guest's bookings from /api/bookings: upcoming first, then past. */
export default function Trips() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data, error, isPending, refresh, refreshing, retry } = useBookings();
  const trips = data?.bookings ?? [];
  const { data: cards } = useSavedStayCards([...new Set(trips.map((t) => t.stay))]);
  const cardFor = (slug: string) => cards?.find((c) => c.id === slug);

  // Coming back to the tab (for example after booking) shows the newest trips.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const today = isoDay(todayDay());
  const upcoming = trips.filter((t) => t.checkOut > today).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const past = trips.filter((t) => t.checkOut <= today);
  const open = (slug: string) => router.push({ pathname: "/stay/[id]", params: { id: slug, source: "trips" } });

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top + 24 }}>
      <Text variant="heading" className="px-5">
        Trips
      </Text>
      {isPending ? (
        <View className="flex-1 items-center justify-center pb-24">
          <ActivityIndicator color={colors.ink} />
        </View>
      ) : error && !data ? (
        <View className="flex-1 justify-center px-5 pb-24">
          <LoadError onRetry={retry} />
        </View>
      ) : trips.length === 0 ? (
        <View className="flex-1 items-center justify-center gap-3 px-5 pb-24">
          <View className="size-16 items-center justify-center rounded-full bg-surface-alt">
            <Icon icon={CalendarDays} size={28} />
          </View>
          <Text variant="title">No trips yet</Text>
          <Text className="text-center">Stays you book will show up here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerClassName="gap-6 px-5 pt-5"
          contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.ink} />}
        >
          {upcoming.length > 0 && (
            <Animated.View layout={REFLOW} className="gap-3">
              <Text variant="section">Upcoming</Text>
              {upcoming.map((t) => (
                <TripCard key={t.id} trip={t} card={cardFor(t.stay)} onPress={() => open(t.stay)} />
              ))}
            </Animated.View>
          )}
          {past.length > 0 && (
            <Animated.View layout={REFLOW} className="gap-3">
              <Text variant="section">Past</Text>
              {past.map((t) => (
                <TripCard key={t.id} trip={t} card={cardFor(t.stay)} onPress={() => open(t.stay)} />
              ))}
            </Animated.View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
