// Native: no canvas here, so the finale is skipped and the 12W results show straight away.
import { useEffect } from "react";

export function GrandFinale({ onDone }: { onDone: () => void }) {
  useEffect(() => onDone(), [onDone]);
  return null;
}
