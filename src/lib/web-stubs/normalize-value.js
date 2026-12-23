/**
 * Web only (swapped in by metro.config.js for react-native-web's own normalizeValueWithProperty).
 * Same as the original, except text sizes become rem instead of px: fontSize and lineHeight
 * numbers are written as n/16 rem. With the browser's default 16px, 1rem = 16px, so the app looks
 * exactly the same; the Text size setting (Settings → Accessibility) and the browser's own text
 * size then scale all text at once by changing the root font size (see src/lib/text-size.ts).
 */
import unitlessNumbers from "react-native-web/dist/exports/StyleSheet/compiler/unitlessNumbers";
import normalizeColor from "react-native-web/dist/exports/StyleSheet/compiler/normalizeColor";

const colorProps = {
  backgroundColor: true,
  borderColor: true,
  borderTopColor: true,
  borderRightColor: true,
  borderBottomColor: true,
  borderLeftColor: true,
  color: true,
  shadowColor: true,
  textDecorationColor: true,
  textShadowColor: true,
};
const remProps = { fontSize: true, lineHeight: true };

export default function normalizeValueWithProperty(value, property) {
  if (typeof value === "number" && property != null && remProps[property]) return `${value / 16}rem`;
  if ((property == null || !unitlessNumbers[property]) && typeof value === "number") return `${value}px`;
  if (property != null && colorProps[property]) return normalizeColor(value);
  return value;
}
