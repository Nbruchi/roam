import { BottomSheet, RNHostView } from "@expo/ui";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/theme";

/**
 * Bottom sheet for screen content: @expo/ui's native sheet (Compose on Android, SwiftUI on iOS)
 * with React Native content hosted inside. Used instead of `formSheet` routes, which render
 * invisibly on Android with react-native-screens 4.30 (software-mansion/react-native-screens#4010).
 *
 * `half` rests at half height and drags to full; `full` always opens full (use it with a footer,
 * which would sit below the fold at half height).
 */
export function Sheet({
  isPresented,
  onDismiss,
  size = "half",
  footer,
  children,
}: {
  isPresented: boolean;
  onDismiss: () => void;
  size?: "half" | "full";
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <BottomSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      snapPoints={size === "full" ? ["full"] : ["half", "full"]}
      containerColor={colors.surface}
      contentPadding={0}
    >
      <RNHostView>
        <View className="flex-1 bg-surface">
          <ScrollView
            nestedScrollEnabled
            className="flex-1"
            contentContainerClassName="gap-3 px-5 pt-2"
            contentContainerStyle={{ paddingBottom: footer ? 24 : insets.bottom + 24 }}
          >
            {children}
          </ScrollView>
          {footer && (
            <View className="border-t border-line bg-surface px-5 pt-4" style={{ paddingBottom: insets.bottom + 16 }}>
              {footer}
            </View>
          )}
        </View>
      </RNHostView>
    </BottomSheet>
  );
}
