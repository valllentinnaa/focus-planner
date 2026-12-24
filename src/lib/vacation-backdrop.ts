import { useEffect } from "react";
import { Platform } from "react-native";

/**
 * Vacation mode's sunlit-water background (light theme only, web). The page and the top bar get the
 * same picture, fixed to the window, so they read as one surface; cards keep their own paper.
 */
const CSS = `
:root[data-vacation][data-theme="light"] #fp-screen, :root[data-vacation][data-theme="light"] #fp-header { ${rule()} }
@media (prefers-color-scheme: light) { :root[data-vacation][data-theme="system"] #fp-screen, :root[data-vacation][data-theme="system"] #fp-header { ${rule()} } }
:root[data-vacation] #fp-screen > div { background-color: transparent !important; }
`;
function rule() {
  return `background-image: url("/backgrounds/vacation-light.webp") !important; background-size: cover !important; background-position: center top !important; background-attachment: fixed !important;`;
}

let installed = false;
function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const el = document.createElement("style");
  el.id = "fp-vacation";
  el.textContent = CSS;
  document.head.appendChild(el);
}

/** Show the vacation background while `on` (Week or Today page during a vacation). */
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
