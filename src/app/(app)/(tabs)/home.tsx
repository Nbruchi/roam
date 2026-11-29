import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Search } from "lucide-react-native";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CATEGORIES, type Category } from "@/components/home/categories";
import { LoadError, RefreshFailed, StayCardSkeleton } from "@/components/home/load-states";
import { PromptBar } from "@/components/home/prompt-bar";
import { StayCard } from "@/components/home/stay-card";
import { Wordmark } from "@/components/onboarding/brand";
import { Chip, Icon, PressableScale, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { useStays } from "@/lib/sanity/hooks";
import { colors } from "@/theme";
import { useSearch } from "@/lib/search/search-context";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

// Entrance plays once per app session (the tab stays mounted). Built once at module scope.
const enter = (i: number) =>
  FadeInDown.duration(250).easing(EASE_OUT).delay(i * 40).reduceMotion(ReduceMotion.System);
const ENTER = [0, 1, 2, 3, 4, 5].map(enter);
const CARD_IN = FadeIn.duration(200).reduceMotion(ReduceMotion.System);
const CARD_OUT = FadeOut.duration(150).reduceMotion(ReduceMotion.System);
const REFLOW = LinearTransition.duration(200).easing(EASE_OUT).reduceMotion(ReduceMotion.System);

export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();
  const { submit } = useSearch();
  const [category, setCategory] = useState<Category>("all");
  // After the first category change, cards fade in place instead of replaying the entrance.
  const [changed, setChanged] = useState(false);

  const { data: stays = [], isPending, error, refreshing, refresh, retry, refreshError } = useStays(
    category === "all" ? undefined : category,
  );

  useEffect(() => {
    if (error || refreshError) console.warn("[home] stays failed to load", error ?? refreshError);
  }, [error, refreshError]);
  const label = CATEGORIES.find((c) => c.key === category)!.label;

  const pick = (key: Category) => {
    if (key === category) return;
    selectionTick();
    setChanged(true);
    setCategory(key);
  };

  const search = (text: string) => {
    lightImpact();
    posthog?.capture("search_submitted", { entry_point: "home", query_length: text.length });
    submit(text);
    router.navigate("/search");
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerClassName="px-5"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 140 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.inkMuted} />}
    >
      <Animated.View entering={ENTER[0]} className="flex-row items-center justify-between">
        <Wordmark height={36} />
        <View className="size-[88px] overflow-hidden rounded-full bg-highlight-soft">
          {user?.imageUrl && (
            <Image
              source={{ uri: user.imageUrl }}
              contentFit="cover"
              style={{ flex: 1 }}
              accessibilityLabel="Your profile photo"
            />
          )}
        </View>
      </Animated.View>

      <Animated.View entering={ENTER[1]} className="mt-4 gap-1">
        <Text className="font-jakarta-semibold text-title text-ink-muted">
          {user?.firstName ? `Hey, ${user.firstName} 👋` : "Hey there 👋"}
        </Text>
        <View className="flex-row items-center gap-4">
          <Text variant="hero" accessibilityRole="header" className="flex-1">
            Find your next stay
          </Text>
          <PressableScale
            accessibilityLabel="Open search"
            onPress={() => router.navigate({ pathname: "/search", params: { focus: "1" } })}
            innerClassName="h-[84px] w-16 items-center justify-center rounded-xl bg-surface-alt"
          >
            <Icon icon={Search} size={26} />
          </PressableScale>
        </View>
      </Animated.View>

      <Animated.View entering={ENTER[2]} className="mt-5">
        <PromptBar onSubmit={search} />
      </Animated.View>

      <Animated.View entering={ENTER[3]} className="mt-4 flex-row flex-wrap gap-3">
        {CATEGORIES.map((c) => (
          <Chip
            key={c.key}
            variant="category"
            title={c.label}
            icon={c.icon}
            selected={c.key === category}
            onPress={() => pick(c.key)}
          />
        ))}
      </Animated.View>

      <View className="mt-8 gap-5">
        {stays.map((stay, i) => (
          <Animated.View
            key={stay.id}
            entering={changed ? CARD_IN : i < 2 ? ENTER[4 + i] : undefined}
            exiting={CARD_OUT}
            layout={REFLOW}
          >
            <StayCard
              stay={stay}
              onPress={() => {
                router.push({ pathname: "/stay/[id]", params: { id: stay.id, source: "home" } });
              }}
            />
          </Animated.View>
        ))}
        <RefreshFailed error={refreshError} />
        {isPending && [0, 1].map((i) => <StayCardSkeleton key={i} />)}
        {error && stays.length === 0 && <LoadError onRetry={retry} />}
        {!isPending && !error && stays.length === 0 && (
          <View className="items-center gap-2 py-12">
            <Text variant="title">No {label.toLowerCase()} yet</Text>
            <Text className="text-center">New stays are added every week. Try another category.</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
