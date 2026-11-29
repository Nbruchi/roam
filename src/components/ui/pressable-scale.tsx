import { useState } from "react";
import { Pressable, type PressableProps } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

/** Strong ease-out (expo-animation skill). */
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

/**
 * Press feedback: scales to 0.97 in 120ms on press-in (a CSS transition on the UI thread),
 * or dims to 0.85 when the system asks for reduced motion.
 * `className` sizes and places the pressable; `innerClassName` styles the box that scales.
 */
export function PressableScale({
  className,
  innerClassName,
  children,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, "children" | "style"> & {
  className?: string;
  innerClassName?: string;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      pressRetentionOffset={16}
      className={className}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      {...props}
    >
      <Animated.View
        className={innerClassName}
        style={
          reduced
            ? {
                opacity: pressed ? 0.85 : 1,
                transitionProperty: "opacity",
                transitionDuration: 120,
                transitionTimingFunction: EASE_OUT,
              }
            : {
                transform: [{ scale: pressed ? 0.97 : 1 }],
                transitionProperty: "transform",
                transitionDuration: 120,
                transitionTimingFunction: EASE_OUT,
              }
        }
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
