// "Custom" date chip (web/PWA): an invisible native date field sits over the chip, so a tap opens
// the browser's own date picker (wheel on iPhone, calendar on desktop) and picking a date reports it.
import { createElement, useRef } from "react";
import { View } from "react-native";
import type { CustomDateProps } from "./types";

export function CustomDate({ children, onPick, style, accessibilityLabel = "Pick a date" }: CustomDateProps) {
  const ref = useRef<HTMLInputElement | null>(null);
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
        onChange: (e: { target: HTMLInputElement }) => {
          const v = e.target.value; // yyyy-mm-dd
          if (/^\d{4}-\d{2}-\d{2}$/.test(v)) onPick(v);
          e.target.value = "";
        },
        style: { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", border: 0, padding: 0, margin: 0 },
      })}
    </View>
  );
}
