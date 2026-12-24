import { useEffect } from "react";
import { Platform } from "react-native";
import { cssForColors } from "@/theme/theme";

/**
 * Vacation mode in the light theme (web): the sunlit-water photo as the page background, used as
 * is (no blur, filter or fade), with warm ivory cards over it. Dark theme stays as it is.
 */
const PALETTE = {
  paper: "#EBE2D8", // base background (shows while the photo loads)
  muted: "#F0E6DC", // warm ivory
  rule: "#E5DACF", // champagne shadows
  card: "#F7F0E8", // card surfaces
  gold: "#978973", // accent / headings
  ink: "#110D0A", // primary text
};
const LIGHT = (sel: string) => `:root[data-vacation][data-theme="light"] ${sel}`;
const SYSTEM = (sel: string) => `:root[data-vacation][data-theme="system"] ${sel}`;
const vars = `${cssForColors(PALETTE)} --fp-card: rgba(247, 240, 232, 0.86);`;
const bg = `background-color: #EBE2D8 !important; background-image: url("/backgrounds/vacation-light.webp") !important; background-size: cover !important; background-position: center top !important; background-repeat: no-repeat !important; background-attachment: fixed !important;`;
const surfaces = (wrap: (s: string) => string) => `${wrap("#fp-screen")}, ${wrap("#fp-header")} { ${bg} } ${wrap("#fp-screen > div")} { background-color: transparent !important; }`;
const CSS = `
${LIGHT("").trim()} { ${vars} }
${surfaces(LIGHT)}
@media (prefers-color-scheme: light) {
  ${SYSTEM("").trim()} { ${vars} }
  ${surfaces(SYSTEM)}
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
