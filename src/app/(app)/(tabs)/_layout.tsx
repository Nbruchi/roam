import { NativeTabs } from "expo-router/native-tabs";

import { colors, fonts } from "@/theme";

/** Platform tab bar (Material 3 on Android, UITabBar on iOS). Tab switches never animate. */
export default function TabsLayout() {
  return (
    <NativeTabs
      backgroundColor={colors.surface}
      indicatorColor={colors.primary}
      iconColor={{ default: colors.ink, selected: colors.ink }}
      tintColor={colors.ink}
      rippleColor={colors.surfaceAlt}
      labelVisibilityMode="labeled"
      labelStyle={{
        default: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
        selected: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
      }}
    >
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="trips">
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        <NativeTabs.Trigger.Label>Trips</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: "person", selected: "person.fill" }} md="person" />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
