// "Custom" date chip (native): tap opens a small dd/mm/yyyy field (no native date picker installed).
import { useState } from "react";
import { Pressable, View } from "react-native";
import { maskDMY, parseDMY } from "@/lib/dates";
import { RuleInput } from "../ui";
import type { CustomDateProps } from "./types";

export function CustomDate({ children, onPick, style, accessibilityLabel = "Pick a date" }: CustomDateProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open)
    return (
      <Pressable style={style} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={() => setOpen(true)}>
        {children}
      </Pressable>
    );
  return (
    <View style={style}>
      <RuleInput
        autoFocus
        value={text}
        onChangeText={(v) => setText(maskDMY(v, text))}
        placeholder="dd/mm/yyyy"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        style={{ width: 110, fontSize: 13 }}
        onBlur={() => setOpen(false)}
        onSubmitEditing={() => {
          const iso = parseDMY(text);
          if (iso) onPick(iso);
          setOpen(false);
        }}
      />
    </View>
  );
}
