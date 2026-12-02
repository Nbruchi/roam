import { Check } from "lucide-react-native";
import { View } from "react-native";
import Animated, { cubicBezier, Easing, FadeInDown, ReduceMotion, useReducedMotion } from "react-native-reanimated";

import { Icon } from "@/components/ui";

// Rare moment, so it gets the delight budget: the badge grows in, one soft halo ripples out, then
// the details rise in a short stagger. Ease-out only, transform + opacity only, nothing loops.
const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const BADGE_IN = {
  from: { opacity: 0, transform: [{ scale: 0.6 }] },
  to: { opacity: 1, transform: [{ scale: 1 }] },
};
const CHECK_IN = {
  from: { opacity: 0, transform: [{ scale: 0.5 }, { rotate: "-20deg" }] },
  to: { opacity: 1, transform: [{ scale: 1 }, { rotate: "0deg" }] },
};
const HALO = {
  from: { opacity: 0.5, transform: [{ scale: 1 }] },
  to: { opacity: 0, transform: [{ scale: 1.8 }] },
};

/** Staggered rise for the lines under the badge. `step` 0, 1, 2… */
export const riseIn = (step: number) =>
  FadeInDown.duration(300)
    .delay(220 + step * 70)
    .easing(EASE_OUT)
    .reduceMotion(ReduceMotion.System);

/** The success badge. With reduced motion it simply appears (no scale, no halo). */
export function BookedBadge() {
  const reduced = useReducedMotion();
  return (
    <View className="size-24 items-center justify-center">
      {!reduced && (
        <Animated.View
          pointerEvents="none"
          className="absolute size-20 rounded-full bg-success-soft"
          style={{
            opacity: 0,
            animationName: HALO,
            animationDuration: "700ms",
            animationDelay: "250ms",
            animationTimingFunction: CSS_EASE_OUT,
            animationFillMode: "forwards",
          }}
        />
      )}
      <Animated.View
        className="size-20 items-center justify-center rounded-full bg-success-soft"
        style={
          reduced
            ? undefined
            : { animationName: BADGE_IN, animationDuration: "400ms", animationTimingFunction: CSS_EASE_OUT, animationFillMode: "both" }
        }
      >
        <Animated.View
          className="size-12 items-center justify-center rounded-full bg-success"
          style={
            reduced
              ? undefined
              : {
                  animationName: CHECK_IN,
                  animationDuration: "350ms",
                  animationDelay: "120ms",
                  animationTimingFunction: CSS_EASE_OUT,
                  animationFillMode: "both",
                }
          }
        >
          <Icon icon={Check} size={28} color="white" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
