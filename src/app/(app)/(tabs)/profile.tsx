import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { Bell, Briefcase, CircleHelp, CreditCard, FileText, MapPin, Settings, Star, UserRound } from "lucide-react-native";
import { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Wordmark } from "@/components/onboarding/brand";
import { ComingSoonSheet, PolicySheet } from "@/components/profile/info-sheets";
import { Icon, IconButton, PolicyCard, PressableScale, ProfileGroup, ProfileRow, Text } from "@/components/ui";
import { useBookings } from "@/lib/booking/hooks";
import { homeCity } from "@/lib/profile";
import { useProfileContent } from "@/lib/sanity/hooks";
import { useSavedStays } from "@/lib/saved/saved-provider";

type PolicySlug = "support" | "cancellations";

/** Profile tab (profile.png): who's signed in, their stats, and the account and preference rows. */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();
  const { ids: savedIds } = useSavedStays();
  // Same cache entry as the Trips tab, so a new booking shows here as soon as it's confirmed.
  const bookings = useBookings();
  const tripCount = bookings.data ? String(bookings.data.bookings.length) : "–";
  const refreshBookings = bookings.refresh;
  useFocusEffect(
    useCallback(() => {
      void refreshBookings();
    }, [refreshBookings]),
  );
  const content = useProfileContent();
  const [comingSoon, setComingSoon] = useState<string>();
  const [policySlug, setPolicySlug] = useState<PolicySlug>();

  const city = homeCity(user);
  const policy = content.data?.policies.find((p) => p.slug === policySlug);
  const cancellation = content.data?.cancellation;

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-4 px-5"
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 140 }}
      >
        <View className="flex-row items-center justify-between pb-2">
          <Wordmark height={40} />
          <IconButton
            icon={Settings}
            label="Settings"
            bordered={false}
            onPress={() => router.push("/profile/settings")}
          />
        </View>

        <View className="flex-row items-center gap-4 rounded-xl bg-surface-alt/60 p-4">
          <View className="size-[104px] overflow-hidden rounded-full bg-highlight-soft">
            {user?.imageUrl && (
              <Image
                source={{ uri: user.imageUrl }}
                contentFit="cover"
                style={{ flex: 1 }}
                accessibilityLabel="Your profile photo"
              />
            )}
          </View>
          <View className="flex-1 items-start gap-1">
            <Text variant="profileName" numberOfLines={2}>
              {user?.fullName || "Roam guest"}
            </Text>
            {city && (
              <View className="flex-row items-center gap-1">
                <Icon icon={MapPin} size={18} color="inkMuted" />
                <Text className="flex-1" numberOfLines={1}>
                  {city}
                </Text>
              </View>
            )}
            <View className="mt-1 flex-row items-center gap-2 rounded-full bg-lavender-soft px-4 py-2">
              <Icon icon={Star} size={20} color="primary" fill="primary" />
              <Text variant="label" className="font-jakarta-medium">
                Roam Explorer
              </Text>
            </View>
          </View>
        </View>

        <View className="flex-row rounded-xl border border-line py-4">
          <Stat value={tripCount} label="Trips" onPress={() => router.navigate("/trips")} />
          <View className="my-1 w-px bg-line" />
          <Stat value={String(savedIds.length)} label="Saved" onPress={() => router.push("/profile/saved")} />
          <View className="my-1 w-px bg-line" />
          <Stat value="–" label="Rating" star />
        </View>

        <Section title="Account">
          <ProfileRow tile icon={UserRound} title="Personal info" onPress={() => router.push("/profile/personal-info")} />
          <ProfileRow tile icon={CreditCard} title="Payment methods" onPress={() => setComingSoon("Payment methods")} />
          <ProfileRow tile icon={Briefcase} title="Trips" onPress={() => router.navigate("/trips")} />
        </Section>

        <Section title="Preferences">
          <ProfileRow tile icon={Bell} title="Notifications" onPress={() => setComingSoon("Notifications")} />
          <ProfileRow tile icon={CircleHelp} title="Help & support" onPress={() => setPolicySlug("support")} />
        </Section>

        {cancellation && (
          <PolicyCard
            icon={FileText}
            title={cancellation.headline}
            description={cancellation.summary}
            onPress={() => setPolicySlug("cancellations")}
          />
        )}
      </ScrollView>

      <ComingSoonSheet title={comingSoon} onDismiss={() => setComingSoon(undefined)} />
      <PolicySheet policy={policy} isPresented={!!policySlug} onDismiss={() => setPolicySlug(undefined)} />
    </View>
  );
}

function Stat({ value, label, star, onPress }: { value: string; label: string; star?: boolean; onPress?: () => void }) {
  const a11yLabel = `${label}: ${value === "–" ? "none yet" : value}`;
  const body = (
    <>
      <View className="flex-row items-center gap-1.5">
        {star && <Icon icon={Star} size={22} color="primary" fill="primary" />}
        <Text variant="title">{value}</Text>
      </View>
      <Text>{label}</Text>
    </>
  );
  if (onPress) {
    return (
      <PressableScale
        className="flex-1"
        innerClassName="items-center gap-1"
        accessibilityLabel={a11yLabel}
        accessibilityHint={`Opens your ${label.toLowerCase()} stays`}
        onPress={onPress}
      >
        {body}
      </PressableScale>
    );
  }
  return (
    <View className="flex-1 items-center gap-1" accessible accessibilityLabel={a11yLabel}>
      {body}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3 rounded-xl bg-surface-alt/60 p-2 pt-5">
      <Text variant="section" className="px-3">
        {title}
      </Text>
      <ProfileGroup inset>{children}</ProfileGroup>
    </View>
  );
}
