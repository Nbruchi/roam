import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CATEGORIES } from "@/components/home/categories";
import { Button, Chip, Stepper, Text, Toggle } from "@/components/ui";
import { AMENITY_KEYS, AMENITY_LABELS } from "@/data/amenities";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { emptyFilters, type Filters } from "@/lib/search/parse";
import { useStayCount } from "@/lib/sanity/hooks";
import { useSearch } from "@/lib/search/search-context";

const PRICES = [undefined, 150, 300, 500] as const;

/**
 * Filter sheet (not designed; built from existing components). Edits a draft of the active
 * filters; only "Show N stays" applies it. Place and soft words carry over untouched.
 */
export default function FiltersSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { filters, setFilters } = useSearch();
  const [draft, setDraft] = useState<Filters>(filters);
  const { data: count, isPending: counting } = useStayCount(draft);

  const edit = (next: Partial<Filters>) => {
    selectionTick();
    setDraft((d) => ({ ...d, ...next }));
  };

  const apply = () => {
    lightImpact();
    setFilters(draft);
    router.back();
  };

  return (
    <View className="flex-1 bg-surface">
      <ScrollView contentContainerClassName="gap-7 px-5 pb-6 pt-8">
        <Text variant="heading">Filters</Text>

        <Section title="Type">
          <View className="flex-row flex-wrap gap-3">
            {CATEGORIES.map((c) => {
              const type = c.key === "all" ? undefined : c.key;
              return (
                <Chip
                  key={c.key}
                  variant="category"
                  title={c.key === "all" ? "Any" : c.label}
                  icon={c.icon}
                  selected={draft.type === type}
                  onPress={() => edit({ type })}
                />
              );
            })}
          </View>
        </Section>

        <Section title="Max price per night">
          <View className="flex-row flex-wrap gap-3">
            {PRICES.map((p) => (
              <Chip
                key={p ?? "any"}
                title={p ? `$${p}` : "Any"}
                selected={draft.maxPrice === p}
                onPress={() => edit({ maxPrice: p })}
              />
            ))}
            {draft.maxPrice && !PRICES.includes(draft.maxPrice as (typeof PRICES)[number]) && (
              <Chip title={`$${draft.maxPrice}`} selected onPress={() => edit({ maxPrice: undefined })} />
            )}
          </View>
        </Section>

        <View className="flex-row items-center justify-between">
          <View className="gap-1">
            <Text variant="label">Guests</Text>
            <Text variant="caption">{draft.guests ? `At least ${draft.guests}` : "Any number"}</Text>
          </View>
          <Stepper
            label="Guests"
            min={1}
            max={12}
            value={draft.guests ?? 1}
            onChange={(n) => edit({ guests: n > 1 ? n : undefined })}
          />
        </View>

        <View className="flex-row items-center justify-between">
          <Text variant="label">Pet friendly</Text>
          <Toggle label="Pet friendly" value={!!draft.pets} onValueChange={(v) => edit({ pets: v || undefined })} />
        </View>

        <Section title="Amenities">
          <View className="flex-row flex-wrap gap-3">
            {AMENITY_KEYS.map((a) => {
              const on = draft.amenities.includes(a);
              return (
                <Chip
                  key={a}
                  title={AMENITY_LABELS[a]}
                  selected={on}
                  onPress={() =>
                    edit({ amenities: on ? draft.amenities.filter((x) => x !== a) : [...draft.amenities, a] })
                  }
                />
              );
            })}
          </View>
        </Section>
      </ScrollView>

      <View
        className="flex-row gap-3 border-t border-line bg-surface px-5 pt-4"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <Button
          title="Clear all"
          variant="secondary"
          className="flex-1"
          onPress={() => edit({ ...emptyFilters(), place: undefined, soft: [] })}
        />
        <Button
          title={count === undefined ? "Counting…" : `Show ${count} ${count === 1 ? "stay" : "stays"}`}
          className="flex-[2]"
          disabled={counting || count === 0}
          onPress={apply}
        />
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text variant="label">{title}</Text>
      {children}
    </View>
  );
}
