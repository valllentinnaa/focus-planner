// "Custom" date chip (web/PWA): an invisible native date field sits over the chip, so a tap opens
// the browser's own date picker (wheel on iPhone, calendar on desktop) and picking a date reports it.
import { createElement, useRef } from "react";
import { View } from "react-native";
import type { CustomDateProps } from "./types";

const IOS =
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export function CustomDate({ children, onPick, style, accessibilityLabel = "Pick a date" }: CustomDateProps) {
  const ref = useRef<HTMLInputElement | null>(null);
  const commit = (el: HTMLInputElement) => {
    const v = el.value; // yyyy-mm-dd
    el.value = "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) onPick(v);
  };
  return (
    <View style={[style, { position: "relative" }]}>
      {children}
      {createElement("input", {
        ref,
        type: "date",
        "aria-label": accessibilityLabel,
        onClick: () => {
          // Desktop browsers open the calendar on click only with showPicker (where supported).
          try {
            ref.current?.showPicker?.();
          } catch {
            /* not allowed here: the native field still opens on tap */
          }
        },
        // iPhone fills in a date the moment the wheel opens and on every spin, so there the pick
        // counts only when the picker closes (✓ / tap outside). Elsewhere, picking is final.
        onChange: (e: { target: HTMLInputElement }) => {
          if (IOS) return;
          commit(e.target);
        },
        onBlur: (e: { target: HTMLInputElement }) => {
          if (IOS) commit(e.target);
        },
        style: { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", border: 0, padding: 0, margin: 0 },
      })}
    </View>
  );
}
