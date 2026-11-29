import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  FileText,
  Heart,
  MapPin,
  MessageCircleMore,
  Share2,
  Star,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  Share,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadError } from "@/components/home/load-states";
import { CancellationSheet } from "@/components/stay/cancellation-sheet";
import { HostSheet } from "@/components/stay/host-sheet";
import { HouseRulesSheet } from "@/components/stay/house-rules-sheet";
import { Alert, Button, Icon, IconButton, PolicyCard, PressableScale, Text } from "@/components/ui";
import { amenityTag } from "@/data/amenity-icons";
import { posthog } from "@/config/posthog";
import { SAMPLE_NIGHTS, sampleTotal } from "@/lib/booking/total";
import { lightImpact } from "@/lib/haptics";
import { useBookingSettings, useStay } from "@/lib/sanity/hooks";
import { photoUrl } from "@/lib/sanity/image";
import { useSearch } from "@/lib/search/search-context";

// Estimated from the design: photo height is about 0.9 of the width (the sheet overlaps its bottom).
const GALLERY_HEIGHT_RATIO = 0.9;
const COMING_SOON_MS = 3000;

type StaySheet = "house-rules" | "cancellation" | "host";

export default function StayDetail() {
  const { id, source } = useLocalSearchParams<{ id: string; source?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { saved, toggleSaved } = useSearch();
  const { data: stay, isPending, error, retry } = useStay(id);
  const { data: settings } = useBookingSettings();
  const [page, setPage] = useState(0);
  const [comingSoon, setComingSoon] = useState(false);
  const [sheet, setSheet] = useState<StaySheet | null>(null);
  const tracked = useRef<string>(undefined);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  const galleryHeight = Math.round(width * GALLERY_HEIGHT_RATIO);

  useEffect(() => {
    if (error) console.warn("[stay] failed to load", id, error);
  }, [error, id]);

  // One event per opened stay, once the stay is known to exist. No titles or personal data.
  useEffect(() => {
    if (!stay || tracked.current === stay.id) return;
    tracked.current = stay.id;
    posthog?.capture("stay_opened", { stay_id: stay.id, source: source ?? "link" });
  }, [stay, source]);

  useEffect(() => {
    if (!comingSoon) return;
    const t = setTimeout(() => setComingSoon(false), COMING_SOON_MS);
    return () => clearTimeout(t);
  }, [comingSoon]);

  if (isPending) {
    return (
      <View className="flex-1 bg-surface" accessibilityLabel="Loading stay">
        <View style={{ height: galleryHeight }} className="w-full bg-surface-alt" />
        <View className="-mt-8 flex-1 gap-3 rounded-t-sheet bg-surface px-5 pt-6">
          <View className="h-7 w-4/5 rounded-full bg-surface-alt" />
          <View className="h-5 w-2/5 rounded-full bg-surface-alt" />
          <View className="mt-4 h-24 w-full rounded-xl bg-surface-alt" />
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

  const photos = stay.photos?.length ? stay.photos : stay.photo ? [stay.photo] : [];
  const isSaved = saved.has(stay.id);
  const total = settings
    ? sampleTotal(stay.pricePerNight, stay.cleaningFee, settings.serviceFeePercent)
    : undefined;
  const barHeight = 96 + insets.bottom;
  const host = stay.host;
  const closeSheet = () => setSheet(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  const onShare = () => {
    Share.share({ message: `${stay.title} in ${stay.city}, ${stay.state}. roam://stay/${stay.id}` }).catch((e) =>
      console.warn("[stay] share failed", e),
    );
  };

  const onSave = () => {
    if (!isSaved) lightImpact();
    posthog?.capture("saved_stay_updated", { action: isSaved ? "removed" : "saved", stay_id: stay.id });
    toggleSaved(stay.id);
  };

  return (
    <View className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ paddingBottom: barHeight + 16 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: galleryHeight }} className="w-full bg-surface-alt">
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onScroll}
            accessibilityLabel="Photos"
          >
            {photos.map((photo, i) => (
              <Image
                key={photo.asset.url}
                source={{ uri: photoUrl(photo, 1200, 1200) }}
                placeholder={photo.asset.metadata?.lqip ? { uri: photo.asset.metadata.lqip } : undefined}
                accessibilityLabel={photo.alt ?? `${stay.title}, photo ${i + 1}`}
                contentFit="cover"
                transition={200}
                style={{ width, height: galleryHeight }}
              />
            ))}
          </ScrollView>
          <IconButton
            icon={ChevronLeft}
            label="Back"
            size="nav"
            variant="outline"
            onPress={back}
            className="absolute left-5"
            style={{ top: insets.top + 8 }}
          />
          <View className="absolute right-5 flex-row gap-3" style={{ top: insets.top + 8 }}>
            <IconButton icon={Share2} label="Share this stay" size="nav" variant="outline" onPress={onShare} />
            <IconButton
              icon={Heart}
              label={isSaved ? "Remove from saved" : "Save this stay"}
              size="nav"
              variant="outline"
              iconColor={isSaved ? "danger" : "ink"}
              fill={isSaved ? "danger" : undefined}
              onPress={onSave}
            />
          </View>
          {photos.length > 1 && (
            <View
              accessibilityLabel={`Photo ${page + 1} of ${photos.length}`}
              className="absolute bottom-12 right-5 rounded-full bg-scrim px-4 py-2"
            >
              <Text variant="caption" className="text-surface">
                {page + 1} / {photos.length}
              </Text>
            </View>
          )}
        </View>

        <View className="-mt-8 gap-5 rounded-t-sheet bg-surface px-5 pt-6">
          <View className="flex-row items-start gap-4">
            <Text variant="heading" className="flex-1">
              {stay.title}
            </Text>
            <View
              accessibilityLabel={`Rated ${stay.rating.toFixed(1)} from ${stay.reviewCount} reviews`}
              className="items-center rounded-lg bg-surface-alt px-4 py-2"
            >
              <View className="flex-row items-center gap-1.5">
                <Icon icon={Star} size={20} color="primary" fill="primary" />
                <Text variant="title">{stay.rating.toFixed(1)}</Text>
              </View>
              <Text variant="caption">({stay.reviewCount})</Text>
            </View>
          </View>

          <View className="-mt-2 flex-row items-center gap-2">
            <Icon icon={MapPin} size={20} color="ink" fill="ink" />
            <Text variant="body" className="text-ink">
              {stay.city}, {stay.state}
            </Text>
          </View>

          {stay.highlights.length > 0 && (
            <View className="flex-row justify-between border-b border-line pb-5">
              {stay.highlights.map((h) => {
                const t = amenityTag(h);
                return (
                  <View key={h} className="flex-1 items-center gap-2">
                    <Icon icon={t.icon} size={28} />
                    <Text variant="caption" className="text-center text-ink">
                      {t.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          <View className="gap-3">
            <PolicyCard
              icon={MessageCircleMore}
              title="Ask about policies"
              description="Cancellation, house rules, pets, check-in and more."
              onPress={() => setSheet("house-rules")}
            />
            {stay.cancellation && (
              <PolicyCard
                icon={FileText}
                title={stay.cancellation.headline}
                description={stay.cancellation.summary}
                onPress={() => setSheet("cancellation")}
              />
            )}
          </View>

          {host && (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Hosted by ${host.name}. View host details`}
              onPress={() => setSheet("host")}
              className="border-t border-line pt-4"
              innerClassName="flex-row items-center gap-4"
            >
              <View className="size-14 overflow-hidden rounded-full bg-surface-alt">
                {host.photo && (
                  <Image
                    source={{ uri: photoUrl(host.photo, 160, 160) }}
                    placeholder={host.photo.asset.metadata?.lqip ? { uri: host.photo.asset.metadata.lqip } : undefined}
                    accessibilityLabel={host.photo.alt ?? host.name}
                    contentFit="cover"
                    style={{ flex: 1 }}
                  />
                )}
              </View>
              <View className="flex-1 gap-1">
                <Text variant="label">Hosted by {host.name}</Text>
                {host.isSuperhost ? (
                  <View className="flex-row items-center gap-1.5">
                    <Icon icon={Award} size={18} color="inkMuted" />
                    <Text variant="caption">Superhost</Text>
                  </View>
                ) : host.joinedYear ? (
                  <Text variant="caption">Hosting since {host.joinedYear}</Text>
                ) : null}
              </View>
              <Icon icon={ChevronRight} size={20} />
            </PressableScale>
          )}
        </View>
      </ScrollView>

      {comingSoon && (
        // The bar's own height plus a gap, so the message never covers the button.
        <View className="absolute inset-x-5" style={{ bottom: barHeight + 12 }}>
          <Alert message="Booking is coming soon." onDismiss={() => setComingSoon(false)} />
        </View>
      )}

      <View
        className="absolute inset-x-0 bottom-0 flex-row items-center gap-4 rounded-t-sheet border-t border-line bg-surface px-5 pt-5"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <View className="gap-0.5">
          <Text variant="title">
            ${stay.pricePerNight} <Text variant="body" className="font-jakarta-medium text-ink">/ night</Text>
          </Text>
          {total !== undefined && (
            <Text variant="caption">
              ${total} total · {SAMPLE_NIGHTS} nights
            </Text>
          )}
        </View>
        <Button
          title="Book this stay"
          className="flex-1"
          onPress={() => {
            lightImpact();
            setComingSoon(true);
          }}
        />
      </View>

      <HouseRulesSheet stay={stay} isPresented={sheet === "house-rules"} onDismiss={closeSheet} />
      <CancellationSheet stay={stay} isPresented={sheet === "cancellation"} onDismiss={closeSheet} />
      {host && <HostSheet host={host} isPresented={sheet === "host"} onDismiss={closeSheet} />}
    </View>
  );
}
