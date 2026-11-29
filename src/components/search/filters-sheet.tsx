import { useState } from "react";
import { View } from "react-native";

import { CATEGORIES } from "@/components/home/categories";
import { Button, Chip, Sheet, Stepper, Text, Toggle } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { AMENITY_KEYS, AMENITY_LABELS } from "@/data/amenities";
import { lightImpact, selectionTick } from "@/lib/haptics";
import { emptyFilters, type Filters } from "@/lib/search/parse";
import { useStayCount } from "@/lib/sanity/hooks";
import { useSearch } from "@/lib/search/search-context";

const PRICES = [undefined, 150, 300, 500] as const;

/**
 * Filter sheet (not designed; built from existing components). Edits a draft of the active
 * filters; only "Show N stays" applies it. Fields it doesn't edit (place, min price, bedrooms,
 * avoided options, vibes) carry over untouched. "Clear all" clears every field.
 * The draft starts from the active filters on mount, so the caller remounts it (a new `key`)
 * each time it opens.
 */
export function FiltersSheet({ isPresented, onDismiss }: { isPresented: boolean; onDismiss: () => void }) {
  const { filters, setFilters } = useSearch();
  const [draft, setDraft] = useState<Filters>(filters);
  const { data: count, isPending: counting } = useStayCount(draft);

  const edit = (next: Partial<Filters>) => {
    selectionTick();
    setDraft((d) => ({ ...d, ...next }));
  };

  const apply = () => {
    lightImpact();
    posthog?.capture("filters_applied", {
      type: draft.type ?? "any",
      max_price: draft.maxPrice ?? null,
      guests: draft.guests ?? null,
      pet_friendly: draft.pets === "wanted",
      amenities_count: draft.amenities.length,
      result_count: count ?? null,
    });
    setFilters(draft);
    onDismiss();
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      size="full"
      footer={
        <View className="flex-row gap-3">
          <Button
            title="Clear all"
            variant="secondary"
            className="flex-1"
            onPress={() => {
              selectionTick();
              setDraft(emptyFilters());
            }}
          />
          <Button
            title={count === undefined ? "Counting…" : `Show ${count} ${count === 1 ? "stay" : "stays"}`}
            className="flex-[2]"
            disabled={counting || count === 0}
            onPress={apply}
          />
        </View>
      }
    >
      <View className="gap-7">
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
          <Toggle
            label="Pet friendly"
            value={draft.pets === "wanted"}
            onValueChange={(v) => edit({ pets: v ? "wanted" : undefined })}
          />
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
      </View>
    </Sheet>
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
