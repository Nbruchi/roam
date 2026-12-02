import * as Haptics from "expo-haptics";

// One haptic per user action, fired with the visual change. Never the only feedback:
// many devices have haptics off, so failures are ignored.

/** A value ticked: a chip or category changed. */
export const selectionTick = () => {
  Haptics.selectionAsync().catch(() => {});
};

/** An operation the guest waited on succeeded: a stay was booked. */
export const successNotification = () => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};

/** Something committed: a search submitted, a stay saved, filters applied. */
export const lightImpact = () => {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
