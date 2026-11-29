import { useClerk, useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Alert, Button, Text } from "@/components/ui";
import { posthog } from "@/config/posthog";
import { authErrorMessage } from "@/lib/auth/errors";

/** Simple profile until profile.png gets its own plan. Signing out sends the (app) guard back to sign in. */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const { signOut } = useClerk();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string>();
  const email = user?.primaryEmailAddress?.emailAddress;

  const onSignOut = async () => {
    setSigningOut(true);
    setError(undefined);
    try {
      // Capture before Clerk clears the session; the root identity bridge then resets PostHog.
      posthog?.capture("signed_out");
      await signOut();
    } catch (e) {
      setError(authErrorMessage(e, "profile: signOut()"));
      setSigningOut(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerClassName="gap-8 px-5"
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: 140 }}
    >
      <Text variant="heading">Profile</Text>
      <View className="flex-row items-center gap-4">
        <View className="size-20 overflow-hidden rounded-full bg-highlight-soft">
          {user?.imageUrl && <Image source={{ uri: user.imageUrl }} contentFit="cover" style={{ flex: 1 }} />}
        </View>
        <View className="flex-1 gap-1">
          <Text variant="title" numberOfLines={1}>
            {user?.fullName || "Roam guest"}
          </Text>
          {email && (
            <Text variant="caption" numberOfLines={1}>
              {email}
            </Text>
          )}
        </View>
      </View>
      <View className="gap-4">
        {error && <Alert variant="error" message={error} />}
        <Button title="Sign out" variant="secondary" loading={signingOut} onPress={onSignOut} />
      </View>
    </ScrollView>
  );
}
