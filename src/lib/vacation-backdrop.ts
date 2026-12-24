import { useEffect } from "react";
import { Platform } from "react-native";
import { cssForColors } from "@/theme/theme";

/**
 * Vacation mode (web): a photo as the page background, used as is (no blur, filter or fade).
 * Light theme: sunlit water with warm ivory cards. Dark theme: black sand with charcoal cards.
 */
const PALETTE = {
  paper: "#EBE2D8", // base background (shows while the photo loads)
  muted: "#F0E6DC", // warm ivory
  rule: "#E5DACF", // champagne shadows
  card: "#F7F0E8", // card surfaces
  gold: "#978973", // accent / headings
  ink: "#110D0A", // primary text
};
const DARK_PALETTE = {
  paper: "#0A0A09", // base background
  card: "#1A1A1A", // charcoal
  muted: "#1A1A1A",
  rule: "#2E2D2A", // sand highlights
  ruleStrong: "#4A4740",
  gold: "#CBB28F", // champagne headings and buttons
  ink: "#F4F4F4", // primary text
  calendar: "#D99296", // calendar accent
};
const LIGHT = (sel: string) => `:root[data-vacation][data-theme="light"] ${sel}`;
const SYSTEM = (sel: string) => `:root[data-vacation][data-theme="system"] ${sel}`;
const DARKSEL = (sel: string) => `:root[data-vacation][data-theme="dark"] ${sel}`;
// Cards stay solid (sheets and dialogs use them too); page boxes add their own see-through fill.
const vars = cssForColors(PALETTE);
const darkVars = cssForColors(DARK_PALETTE);
const photo = (file: string, base: string) =>
  `background-color: ${base} !important; background-image: url("/backgrounds/${file}") !important; background-size: cover !important; background-position: center top !important; background-repeat: no-repeat !important; background-attachment: fixed !important;`;
const bg = photo("vacation-light.webp", "#EBE2D8");
const darkBg = photo("vacation-dark.webp", "#0A0A09");
const surfaces = (wrap: (s: string) => string, b: string) => `${wrap("#fp-screen")}, ${wrap("#fp-header")} { ${b} } ${wrap("#fp-scroll")} { background-color: transparent !important; }`;
// The phone's bottom bar sits over the page: always solid.
const solidNav = (wrap: (s: string) => string, color: string) => `${wrap("#fp-bottom-nav")} { background-color: ${color} !important; }`;
const CSS = `
${solidNav(LIGHT, PALETTE.card)}
${solidNav(DARKSEL, DARK_PALETTE.card)}
${LIGHT("").trim()} { ${vars} }
${surfaces(LIGHT, bg)}
${DARKSEL("").trim()} { ${darkVars} }
${surfaces(DARKSEL, darkBg)}
@media (prefers-color-scheme: light) {
  ${solidNav(SYSTEM, PALETTE.card)}
  ${SYSTEM("").trim()} { ${vars} }
  ${surfaces(SYSTEM, bg)}
}
@media (prefers-color-scheme: dark) {
  ${solidNav(SYSTEM, DARK_PALETTE.card)}
  ${SYSTEM("").trim()} { ${darkVars} }
  ${surfaces(SYSTEM, darkBg)}
}
`;

let installed = false;
function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const el = document.createElement("style");
  el.id = "fp-vacation";
  el.textContent = CSS;
  document.head.appendChild(el);
}

/** Show the vacation look while `on` (Week or Today page during a vacation). */
export function useVacationBackdrop(on: boolean) {
  useEffect(() => {
    if (Platform.OS !== "web" || !on || typeof document === "undefined") return;
    install();
    const root = document.documentElement;
    root.dataset.vacation = "1";
    return () => {
      delete root.dataset.vacation;
    };
  }, [on]);
}
