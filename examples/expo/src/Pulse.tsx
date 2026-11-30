import { useEffect } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

/** Slides in over a second. A shot must show the end. */
export function Pulse({ size = 80 }: { size?: number }) {
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withTiming(1, { duration: 1000 });
  }, [on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: on.value }] }));
  return (
    <Animated.View
      style={[{ backgroundColor: "#0b6bcb", borderRadius: size, height: size, width: size }, style]}
    />
  );
}
