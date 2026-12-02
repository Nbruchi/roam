import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

import { Icon } from "./icon";
import { Text } from "./text";

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
const SCRIM_IN = { from: { opacity: 0 }, to: { opacity: 1 } };
const CARD_IN = {
  from: { opacity: 0, transform: [{ scale: 0.95 }] },
  to: { opacity: 1, transform: [{ scale: 1 }] },
};

/**
 * Centered confirm dialog in Roam's styles, replacing the system `Alert.alert`.
 * Tapping the scrim or Android Back calls `onDismiss`. Put the action buttons in `children`.
 */
export function Dialog({
  isPresented,
  onDismiss,
  icon,
  title,
  message,
  children,
}: {
  isPresented: boolean;
  onDismiss: () => void;
  icon?: LucideIcon;
  title: string;
  message?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();

  return (
    <Modal
      visible={isPresented}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onDismiss}
    >
      <Animated.View className="flex-1 items-center justify-center bg-scrim px-6" style={
          reduced
            ? undefined
            : { animationName: SCRIM_IN, animationDuration: "160ms", animationTimingFunction: EASE_OUT, animationFillMode: "both" }
        }>
        <Pressable accessibilityLabel="Close" className="absolute inset-0" onPress={onDismiss} />
        <Animated.View
          accessibilityViewIsModal
          className="w-full max-w-[400px] gap-3 rounded-xl bg-surface p-6"
          style={
            reduced
              ? undefined
              : { animationName: CARD_IN, animationDuration: "200ms", animationTimingFunction: EASE_OUT, animationFillMode: "both" }
          }
        >
          {icon && (
            <View className="mb-1 size-12 items-center justify-center rounded-full bg-surface-alt">
              <Icon icon={icon} />
            </View>
          )}
          <Text variant="heading" accessibilityRole="header">
            {title}
          </Text>
          {message && <Text>{message}</Text>}
          <View className="gap-3 pt-3">{children}</View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
