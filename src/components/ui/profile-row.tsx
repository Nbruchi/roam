import type { LucideIcon } from "lucide-react-native";
import { ChevronRight } from "lucide-react-native";
import { Children } from "react";
import { Pressable, View } from "react-native";

import { cx } from "./cx";
import { Icon } from "./icon";
import { Text } from "./text";

export function ProfileRow({
  icon,
  title,
  tile = false,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  /** Puts the icon on a soft square tile (profile screen rows). */
  tile?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      className={cx("flex-row items-center gap-4 px-4 active:bg-surface-alt", tile ? "min-h-[76px] px-3" : "min-h-14")}
    >
      {tile ? (
        <View className="size-11 items-center justify-center rounded-lg bg-surface-alt">
          <Icon icon={icon} />
        </View>
      ) : (
        <Icon icon={icon} />
      )}
      <Text variant="label" className={cx("flex-1 text-body", tile && "font-jakarta-medium")}>
        {title}
      </Text>
      <Icon icon={ChevronRight} size={20} />
    </Pressable>
  );
}

/**
 * Groups rows with hairline dividers instead of a card per row.
 * `inset`: dividers start after the icon tile and stop short of the edge (tiled rows).
 */
export function ProfileGroup({
  children,
  inset = false,
  className,
}: {
  children: React.ReactNode;
  inset?: boolean;
  className?: string;
}) {
  const rows = Children.toArray(children);
  return (
    <View className={cx("overflow-hidden rounded-xl bg-surface", className)}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 && <View className={cx("h-px bg-line", inset && "ml-[72px] mr-3")} />}
          {row}
        </View>
      ))}
    </View>
  );
}
