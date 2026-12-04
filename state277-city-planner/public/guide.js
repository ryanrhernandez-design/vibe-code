// State 277 City Planner: the Guide. A help dialog whose "Show me" buttons outline the real
// control on the page, and two short tips under the map that anyone can turn off.
//
// Nothing here knows who is signed in or what the plan holds: the tips are the same for
// everyone, so the page never shifts when someone signs in or the plan changes.

const TIPS_KEY = "state277.tips"; // "off" when the tips are off; absent means on
const SPOT_MS = 4000;
const TAP_SLOP = 12; // px a finger may wander and still count as a tap

/**
 * Binds the Guide button, the Guide dialog and the tips. The markup is in index.html.
 * Returns { tipsOn(), setTips(on), open(), show(id, fallbackId) }.
 */
export function initGuide({ $, openDialog, closeDialog, toast }) {
  const dialog = $("guide-dialog");
  const tips = [...document.querySelectorAll(".tip")];
  const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  // ------------------------------------------------------------------ tips

  let on = true;
  try {
    on = localStorage.getItem(TIPS_KEY) !== "off";
  } catch {
    /* storage is closed to this page (embedded): the tips stay on for this visit */
  }

  function applyTips() {
    for (const tip of tips) tip.hidden = !on;
    $("guide-tips")?.setAttribute("aria-pressed", String(on));
  }

  function setTips(next) {
    on = !!next;
    try {
      if (on) localStorage.removeItem(TIPS_KEY);
      else localStorage.setItem(TIPS_KEY, "off");
    } catch {
      /* not saved: the choice still holds until the page is closed */
    }
    applyTips();
  }

  // ------------------------------------------------------------- "Show me"

  let spot = null;
  let spotTimer = 0;
  let downAt = null;

  const onDown = (e) => (downAt = { x: e.clientX, y: e.clientY });
  const onUp = (e) => {
    // A tap clears the outline; a drag (scrolling the page, panning the map) does not.
    const tap = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < TAP_SLOP;
    downAt = null;
    if (tap) clearSpot();
  };

  function clearSpot() {
    clearTimeout(spotTimer);
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("pointerup", onUp, true);
    document.removeEventListener("click", clearSpot, true);
    spot?.classList.remove("spot");
    spot = null;
    downAt = null;
  }

  function visible(el) {
    if (!el.isConnected || el.closest("[hidden]")) return false;
    // Also false inside a folded <details>, where the browser keeps a size for what it does not draw.
    if (typeof el.checkVisibility === "function" && !el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  }

  /**
   * The control to outline: the one asked for if it is on screen, else the stand-in named with
   * it, else the nearest thing around either that is on screen.
   */
  function spotFor(id, fallbackId) {
    const asked = $(id);
    let el = asked && visible(asked) ? asked : (fallbackId && $(fallbackId)) || asked;
    while (el && el !== document.body && !visible(el)) el = el.parentElement;
    return el && el !== document.body ? el : null;
  }

  /** Closes the Guide, scrolls to a control and outlines it for a few seconds. */
  function show(id, fallbackId) {
    if (dialog) closeDialog(dialog);
    clearSpot();
    const el = spotFor(id, fallbackId);
    if (!el) return null;
    spot = el;
    el.classList.add("spot");
    // An open record covers the lower part of a phone screen: bring the control to the top instead.
    const block = document.body.classList.contains("sheet-open") ? "start" : "center";
    el.scrollIntoView({ block, behavior: reducedMotion() ? "auto" : "smooth" });
    spotTimer = setTimeout(clearSpot, SPOT_MS);
    // Capture, so the tap that pressed "Show me" (already past the document) does not count.
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("click", clearSpot, true);
    return el;
  }

  // ------------------------------------------------------------ the dialog

  function open() {
    if (!dialog) return;
    clearSpot();
    applyTips();
    openDialog(dialog);
    dialog.scrollTop = 0;
  }

  $("open-guide")?.addEventListener("click", open);
  dialog?.addEventListener("click", (e) => {
    const button = e.target.closest(".guide-show");
    if (button) show(button.dataset.spot, button.dataset.fallback);
  });
  $("guide-tips")?.addEventListener("click", () => setTips(!on));

  for (const tip of tips) {
    tip.querySelector(".tip-guide")?.addEventListener("click", open);
    tip.querySelector(".tip-close")?.addEventListener("click", () => {
      setTips(false);
      toast("Tips are off. Turn them back on in the Guide (the ? at the top).");
    });
  }

  applyTips();
  return { tipsOn: () => on, setTips, open, show };
}
