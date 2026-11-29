import { MenuView } from "@expo/ui/community/menu";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronDown, ChevronLeft, Search as SearchIcon, SlidersHorizontal } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View, type TextInputInstance } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListingSkeleton, LoadError, RefreshFailed } from "@/components/home/load-states";
import { Button, Chip, Icon, IconButton, Input, ListingCard, Text } from "@/components/ui";
import { amenityTag } from "@/data/amenity-icons";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { photoUrl } from "@/lib/sanity/image";
import { useSearchResults } from "@/lib/sanity/hooks";
import { filterChips } from "@/lib/search/chips";
import { emptyFilters } from "@/lib/search/parse";
import { SORT_LABELS, type Sort } from "@/lib/search/sort";
import { useSearch } from "@/lib/search/search-context";
import { colors } from "@/theme";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const STAGGER = [0, 1, 2, 3, 4].map((i) =>
  FadeInDown.duration(250).easing(EASE_OUT).delay(i * 40).reduceMotion(ReduceMotion.System),
);
const ROW_IN = FadeIn.duration(200).reduceMotion(ReduceMotion.System);
const ROW_OUT = FadeOut.duration(150).reduceMotion(ReduceMotion.System);
const REFLOW = LinearTransition.duration(200).easing(EASE_OUT).reduceMotion(ReduceMotion.System);
const SORTS = Object.keys(SORT_LABELS) as Sort[];

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { query, searchId, revision, filters, sort, saved, submit, setFilters, setSort, toggleSaved } = useSearch();
  const inputRef = useRef<TextInputInstance>(null);

  // Mirror the submitted query into the field when it changes elsewhere (Home).
  const [text, setText] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  if (query !== shownQuery) {
    setShownQuery(query);
    setText(query);
  }

  useEffect(() => {
    if (focus !== "1") return;
    inputRef.current?.focus();
    router.setParams({ focus: undefined });
  }, [focus, router]);

  const { data: results = [], isPending, error, refreshing, refresh, retry, refreshError } = useSearchResults(
    filters,
    sort,
  );

  useEffect(() => {
    if (error || refreshError) console.warn("[search] results failed to load", error ?? refreshError);
  }, [error, refreshError]);
  const chips = filterChips(filters);

  const onSubmit = () => {
    const q = text.trim();
    if (!q) return;
    lightImpact();
    submit(q);
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerClassName="px-5"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.inkMuted} />}
    >
      <View className="flex-row items-center gap-3">
        <IconButton icon={ChevronLeft} label="Back to home" bordered={false} onPress={() => router.navigate("/home")} />
        <Input
          ref={inputRef}
          label="Search stays"
          icon={SearchIcon}
          value={text}
          onChangeText={setText}
          placeholder="Describe your stay"
          returnKeyType="search"
          submitBehavior="blurAndSubmit"
          onSubmitEditing={onSubmit}
          className="flex-1 rounded-full border-transparent"
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filters"
              hitSlop={10}
              onPress={() => router.push("/filters")}
              className="active:opacity-60"
            >
              <Icon icon={SlidersHorizontal} size={24} />
            </Pressable>
          }
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-5 mt-4"
        contentContainerClassName="gap-3 px-5"
        keyboardShouldPersistTaps="handled"
      >
        {chips.map((c) => (
          <Chip
            key={`${c.key}-${c.selected}`}
            title={c.label}
            selected={c.selected}
            onPress={() => {
              selectionTick();
              setFilters(c.toggle(filters));
            }}
          />
        ))}
      </ScrollView>

      <View className="mt-5 flex-row items-center justify-between">
        <Text className="font-jakarta text-body text-ink">
          {isPending ? "Finding stays…" : `${results.length} ${results.length === 1 ? "stay" : "stays"}`}
        </Text>
        <MenuView
          title="Sort by"
          actions={SORTS.map((s) => ({ id: s, title: SORT_LABELS[s], state: s === sort ? "on" : "off" }))}
          onPressAction={({ nativeEvent }) => {
            const next = nativeEvent.event as Sort;
            if (next === sort || !SORTS.includes(next)) return;
            selectionTick();
            setSort(next);
          }}
        >
          <View
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${SORT_LABELS[sort]}`}
            className="flex-row items-center gap-1.5 py-2"
          >
            <Text className="font-jakarta-medium text-body text-ink">
              Sort by <Text className="font-jakarta-bold text-body text-ink">{SORT_LABELS[sort]}</Text>
            </Text>
            <Icon icon={ChevronDown} size={20} />
          </View>
        </MenuView>
      </View>

      <View className="mt-4 empty:hidden">
        <RefreshFailed error={refreshError} />
      </View>

      {/* Remounts per submitted search so its rows play the entrance once. */}
      <Results key={searchId} revision={revision}>
        {(entering) =>
          results.map((stay, i) => (
            <Animated.View key={stay.id} entering={entering(i)} exiting={ROW_OUT} layout={REFLOW}>
              <ListingCard
                title={stay.title}
                location={`${stay.city}, ${stay.state}`}
                rating={stay.rating}
                reviews={stay.reviewCount}
                pricePerNight={stay.pricePerNight}
                imageUrl={stay.photo ? photoUrl(stay.photo, 480, 480) : undefined}
                placeholder={stay.photo?.asset.metadata?.lqip}
                amenities={stay.highlights.slice(0, 2).map(amenityTag)}
                saved={saved.has(stay.id)}
                onToggleSaved={() => {
                  if (!saved.has(stay.id)) lightImpact();
                  toggleSaved(stay.id);
                }}
                onPress={() => router.push({ pathname: "/stay/[id]", params: { id: stay.id } })}
              />
            </Animated.View>
          ))
        }
      </Results>

      {isPending && (
        <View className="mt-4 gap-4">
          {[0, 1, 2].map((i) => (
            <ListingSkeleton key={i} />
          ))}
        </View>
      )}
      {error && results.length === 0 && <LoadError onRetry={retry} />}

      {!isPending && !error && results.length === 0 && (
        <View className="items-center gap-2 py-12">
          <Text variant="title" className="text-center">
            No stays match all of that
          </Text>
          <Text className="text-center">Try removing a filter, such as the price.</Text>
          <Button
            title="Clear filters"
            variant="secondary"
            className="mt-4 self-center"
            onPress={() => {
              selectionTick();
              setFilters(emptyFilters());
            }}
          />
        </View>
      )}
    </ScrollView>
  );
}

/** Rows present when a search lands stagger in; rows added by later refinements just fade in. */
function Results({
  revision,
  children,
}: {
  revision: number;
  children: (entering: (i: number) => typeof ROW_IN | undefined) => React.ReactNode;
}) {
  const [startRevision] = useState(revision);
  const fresh = revision === startRevision;
  return (
    <View className="mt-4 gap-4">
      {children((i) => (fresh ? STAGGER[i] : ROW_IN))}
    </View>
  );
}
