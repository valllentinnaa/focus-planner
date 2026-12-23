// Web: dialogs taller than the screen (large text sizes, short screens) must still be readable.
// Most dialogs centre their card in a full-screen backdrop; when the card is taller than the
// screen, centring pushes its top out of reach. This watches open dialogs and, only for those that
// overflow, starts the card at the top and lets the dialog scroll. Dialogs that fit are untouched.
const FLAG = "data-fp-fit";

function fit() {
  document.querySelectorAll<HTMLElement>('[aria-modal="true"]').forEach((modal) => {
    let overflowing = false;
    modal.querySelectorAll<HTMLElement>("div").forEach((el) => {
      const tooTall = el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0;
      if (el.hasAttribute(FLAG)) {
        // Put centring back once it fits again (e.g. text size lowered).
        const child = el.firstElementChild as HTMLElement | null;
        if (child && child.offsetHeight <= el.clientHeight) {
          el.style.justifyContent = el.style.flexBasis = el.style.flexShrink = "";
          el.removeAttribute(FLAG);
        } else overflowing = true;
        return;
      }
      if (tooTall && getComputedStyle(el).justifyContent === "center" && getComputedStyle(el).overflowY === "visible") {
        // Card from the top, and the dimmed backdrop grows with it (no undimmed strip below).
        el.style.justifyContent = "flex-start";
        el.style.flexBasis = "auto";
        el.style.flexShrink = "0";
        el.setAttribute(FLAG, "");
        overflowing = true;
      }
    });
    modal.style.overflowY = overflowing ? "auto" : "";
  });
}

let queued = false;
const schedule = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    fit();
  });
};

export function watchModalFit() {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  new MutationObserver((records) => {
    // Only care while a dialog is open.
    if (records.length && document.querySelector('[aria-modal="true"]')) schedule();
  }).observe(document.body, { childList: true, subtree: true });
  addEventListener("resize", schedule);
}
