// The vision board's colours: the True Summer palette (cool, soft, muted) plus a near-black.
// Used for the board's background and for the words' text. Stored as #RRGGBB.

export const VISION_COLORS = [
  { name: "Soft white", hex: "#F2EFEC" },
  { name: "Powder blue", hex: "#A9C3D8" },
  { name: "Periwinkle", hex: "#8E9CC8" },
  { name: "Slate blue", hex: "#5F7A9C" },
  { name: "Navy", hex: "#2E3C5A" },
  { name: "Lavender", hex: "#B6A8D1" },
  { name: "Mauve", hex: "#A6869A" },
  { name: "Dusty rose", hex: "#D9A9B4" },
  { name: "Raspberry", hex: "#AE4E6B" },
  { name: "Sea green", hex: "#7AA5A4" },
  { name: "Spruce", hex: "#3F6E6E" },
  { name: "Cool grey", hex: "#9BA3AE" },
  { name: "Almost black", hex: "#141217" },
] as const;

export const isVisionColor = (hex: string | null | undefined): hex is string => !!hex && VISION_COLORS.some((c) => c.hex.toLowerCase() === hex.toLowerCase());

/** A dark colour needs light text on it (relative luminance below ~0.35). */
export function isDark(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L < 0.2;
}
