import { Image } from "expo-image";
import { Award } from "lucide-react-native";
import { View } from "react-native";

import { Icon, Sheet, Tag, Text } from "@/components/ui";
import { photoUrl } from "@/lib/sanity/image";
import type { StayHost } from "@/lib/sanity/types";

/** Who hosts this stay, from the host document in Sanity. */
export function HostSheet({
  host,
  isPresented,
  onDismiss,
}: {
  host: StayHost;
  isPresented: boolean;
  onDismiss: () => void;
}) {
  return (
    <Sheet isPresented={isPresented} onDismiss={onDismiss}>
      <View className="items-center gap-3 pt-2">
        <View className="size-28 overflow-hidden rounded-full bg-surface-alt">
          {host.photo && (
            <Image
              source={{ uri: photoUrl(host.photo, 320, 320) }}
              placeholder={host.photo.asset.metadata?.lqip ? { uri: host.photo.asset.metadata.lqip } : undefined}
              accessibilityLabel={host.photo.alt ?? host.name}
              contentFit="cover"
              style={{ flex: 1 }}
            />
          )}
        </View>
        <Text variant="heading" className="text-center">
          Hosted by {host.name}
        </Text>
        <View className="flex-row flex-wrap justify-center gap-2">
          {host.isSuperhost && (
            <View className="h-9 flex-row items-center gap-2 rounded-full bg-highlight-soft px-4">
              <Icon icon={Award} size={16} />
              <Text variant="caption" className="text-ink">
                Superhost
              </Text>
            </View>
          )}
          {host.joinedYear ? <Tag title={`Hosting since ${host.joinedYear}`} /> : null}
        </View>
        {host.bio ? <Text className="pt-2">{host.bio}</Text> : null}
      </View>
    </Sheet>
  );
}
