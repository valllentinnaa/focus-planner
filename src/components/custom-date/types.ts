import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";

export type CustomDateProps = {
  /** The chip's look (e.g. a "Custom" label). */
  children: ReactNode;
  /** Picked date as yyyy-mm-dd. */
  onPick: (iso: string) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};
