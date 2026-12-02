// Native fallback for the week review's party moment (the 3D effects and sound are web-only).
import { Text } from "react-native";
import { colors } from "@/theme/tokens";

export function Aurora() {
  return null;
}
export function LiveStar({ done }: { done: boolean; delay: number }) {
  return <Text style={{ fontSize: 40, lineHeight: 44, color: done ? colors.gold : colors.mutedForeground }}>{done ? "★" : "☆"}</Text>;
}
export function Glints(_: { start: number }) {
  return null;
}
export function Shimmer({ children }: { children: string; delay: number }) {
  return <>{children}</>;
}
export const playChime = () => false;
export const soundSupported = false;

