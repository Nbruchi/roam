import { MenuView } from "@expo/ui/community/menu";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronDown, ChevronLeft, Search as SearchIcon, SlidersHorizontal } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View, type TextInputInstance } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListingSkeleton, LoadError, RefreshFailed } from "@/components/home/load-states";
import { FiltersSheet } from "@/components/search/filters-sheet";
import { Button, Chip, Icon, IconButton, Input, ListingCard, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { amenityTag } from "@/data/amenity-icons";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { photoUrl } from "@/lib/sanity/image";
import { useSearchResults } from "@/lib/sanity/hooks";
import { filterChips } from "@/lib/search/chips";
import { emptyFilters } from "@/lib/search/parse";
import { isQuickResult } from "@/lib/search/request";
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
  const { query, searchId, revision, filters, sort, request, saved, submit, setFilters, setSort, adoptReading, toggleSaved } =
    useSearch();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersKey, setFiltersKey] = useState(0);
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

  const { data, isPending, isCurrent, error, refreshing, refresh, retry, refreshError } = useSearchResults(request);
  const results = data?.results ?? [];

  // Jev's reading of a new sentence becomes the active filters (and their chips).
  useEffect(() => {
    if (isCurrent && data && request && "text" in request) adoptReading(request, data.filters);
  }, [isCurrent, data, request, adoptReading]);

  // One outcome event per submitted search or refinement, once its own results land. Reads the
  // response's filters, since a new sentence's reading is adopted in the same commit.
  const trackedOutcome = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (searchId === 0 || !isCurrent || !data) return;
    const key = `${searchId}:${revision}`;
    if (trackedOutcome.current === key) return;
    trackedOutcome.current = key;
    const f = data.filters;
    posthog?.capture(data.results.length > 0 ? "search_results_returned" : "search_no_results", {
      result_count: data.results.length,
      query_length: query.length,
      sort,
      search_source: data.source,
      type: f.type ?? "any",
      max_price: f.maxPrice ?? null,
      guests: f.guests ?? null,
      pet_friendly: f.pets === "wanted",
      amenities_count: f.amenities.length,
      soft_intent_count: f.soft.length,
      avoided_count: f.avoidTypes.length + f.avoidAmenities.length + f.avoidSoft.length + (f.pets === "avoided" ? 1 : 0),
    });
  }, [searchId, revision, isCurrent, data, query.length, sort]);

  useEffect(() => {
    if (error || refreshError) console.warn("[search] results failed to load", error ?? refreshError);
  }, [error, refreshError]);
  const chips = filterChips(filters);

  const onSubmit = () => {
    const q = text.trim();
    if (!q) return;
    lightImpact();
    posthog?.capture("search_submitted", { entry_point: "search", query_length: q.length });
    submit(q);
  };

  return (
    <>
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerClassName="px-5"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 140 }}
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
              onPress={() => {
                setFiltersKey((k) => k + 1);
                setFiltersOpen(true);
              }}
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
            posthog?.capture("search_sort_changed", { sort: next });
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
      {!isPending && data && isQuickResult(data.source) && (
        <Text variant="caption">Quick results: some details of your search may be missed.</Text>
      )}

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
                  const isSaved = saved.has(stay.id);
                  if (!isSaved) lightImpact();
                  posthog?.capture("saved_stay_updated", { action: isSaved ? "removed" : "saved", stay_id: stay.id });
                  toggleSaved(stay.id);
                }}
                onPress={() => {
                  router.push({ pathname: "/stay/[id]", params: { id: stay.id, source: "search" } });
                }}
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
    {/* Remounted on every open so its draft starts from the active filters. */}
    <FiltersSheet key={filtersKey} isPresented={filtersOpen} onDismiss={() => setFiltersOpen(false)} />
    </>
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
