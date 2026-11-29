import { usePathname, useRouter, type Href } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { CalendarDays, House, Search, User } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassTabBar, type TabItem } from "@/components/ui";
import { selectionTick } from "@/lib/haptics";

type TabKey = "home" | "search" | "trips" | "profile";

const href = (key: TabKey) => `/${key}` as Href;

const ITEMS: TabItem<TabKey>[] = [
  { key: "home", label: "Home", icon: House },
  { key: "search", label: "Search", icon: Search },
  { key: "trips", label: "Trips", icon: CalendarDays },
  { key: "profile", label: "Profile", icon: User },
];

/**
 * Custom tab bar: the selected tab is a yellow pill around its icon and label, as designed.
 * NativeTabs can't do that (its indicator only sits behind the icon). Tab switches never animate.
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const active = (ITEMS.find((i) => pathname.startsWith(`/${i.key}`))?.key ?? "home") as TabKey;

  return (
    <Tabs>
      <TabSlot />
      {/* Registers the routes; the visible bar is drawn below. */}
      <TabList style={{ display: "none" }}>
        {ITEMS.map((i) => (
          <TabTrigger key={i.key} name={i.key} href={href(i.key)} />
        ))}
      </TabList>
      <View pointerEvents="box-none" className="absolute inset-x-3" style={{ bottom: Math.max(insets.bottom, 12) }}>
        <GlassTabBar
          items={ITEMS}
          active={active}
          onChange={(key) => {
            if (key === active) return;
            selectionTick();
            router.navigate(href(key));
          }}
        />
      </View>
    </Tabs>
  );
}
