// The month card as an Instagram-story picture (1080×1920 PNG), drawn on a canvas in the browser:
// the check-in's paper and soft gold glows, the open oyster, the 12-week %, the month in numbers,
// life areas, your note, and focus-planner.app at the bottom. Web only (returns null elsewhere).
import { format } from "date-fns";
import { Platform } from "react-native";
import type { MonthCardData } from "@/components/checkin/month-card";
import { fromISO } from "./dates";

export const STORY_LINK = "https://focus-planner.app";
const W = 1080;
const H = 1920;
const PAPER = "#f2efe8";
const INK = "#2b2926";
const SOFT = "#8a8478";
const GOLD = "#a69b85";
const RULE = "#ddd6c8";
const SERIF = "InstrumentSerif_400Regular, 'Instrument Serif', Georgia, serif";
const SERIF_I = "InstrumentSerif_400Regular_Italic, 'Instrument Serif', Georgia, serif";
const SANS = "WorkSans_400Regular, 'Work Sans', system-ui, sans-serif";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Wrap text into lines that fit `max` px. */
function lines(ctx: CanvasRenderingContext2D, text: string, max: number, limit = 6) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > limit) return [...out.slice(0, limit - 1), `${out[limit - 1]}…`];
  return out;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  // Letter-spaced small caps-ish label, centred on x.
  const chars = [...text];
  const width = chars.reduce((w, c) => w + ctx.measureText(c).width + spacing, -spacing);
  let cx = x - width / 2;
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + spacing;
  }
}

export async function storyCardPng(data: MonthCardData): Promise<Blob | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.textBaseline = "alphabetic";

  // Paper with three soft gold glows.
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, a] of [
    [220, 260, 700, 0.3],
    [920, 880, 760, 0.24],
    [120, 1700, 680, 0.22],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(166,155,133,${a})`);
    g.addColorStop(1, "rgba(166,155,133,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const cx = W / 2;
  const m = fromISO(data.month);
  ctx.textAlign = "left";
  ctx.fillStyle = SOFT;
  ctx.font = `28px ${SANS}`;
  spaced(ctx, `${format(m, "MMMM yyyy")} · CHECK-IN`.toUpperCase(), cx, 190, 7);

  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = `104px ${SERIF_I}`;
  ctx.fillText(data.name ? `${data.name}’s ${format(m, "MMMM")}` : format(m, "MMMM"), cx, 320);

  const oyster = await loadImage("/loader/oyster-mark.webp");
  if (oyster) ctx.drawImage(oyster, cx - 160, 380, 320, 320);

  let y = 760;
  if (data.twelveWeeks) {
    ctx.fillStyle = INK;
    ctx.font = `190px ${SERIF}`;
    ctx.fillText(`${data.twelveWeeks.percent}%`, cx, y + 150);
    ctx.fillStyle = SOFT;
    ctx.font = `34px ${SANS}`;
    ctx.fillText(`of my 12-week goals · ${data.twelveWeeks.done} of ${data.twelveWeeks.total}`, cx, y + 215);
    ctx.fillStyle = RULE;
    ctx.fillRect(cx - 300, y + 250, 600, 6);
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - 300, y + 250, (600 * data.twelveWeeks.percent) / 100, 6);
    y += 300;
  }

  ctx.fillStyle = GOLD;
  ctx.font = `120px ${SERIF}`;
  ctx.fillText(String(data.doneCount), cx, y + 110);
  ctx.fillStyle = SOFT;
  ctx.font = `34px ${SANS}`;
  ctx.fillText("things done this month", cx, y + 165);
  y += 230;

  for (const a of data.areas.slice(0, 4)) {
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = `34px ${SANS}`;
    ctx.fillText(a.label, 150, y + 12);
    ctx.fillStyle = RULE;
    ctx.fillRect(560, y, 260, 5);
    ctx.fillStyle = GOLD;
    ctx.fillRect(560, y, a.total ? (260 * a.done) / a.total : 0, 5);
    ctx.textAlign = "right";
    ctx.fillStyle = SOFT;
    ctx.font = `30px ${SANS}`;
    ctx.fillText(`${a.done}/${a.total}`, 930, y + 12);
    y += 70;
  }

  if (data.note.trim()) {
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `60px ${SERIF_I}`;
    y += 50;
    for (const l of lines(ctx, `“${data.note.trim()}”`, 820, 4)) {
      ctx.fillText(l, cx, y);
      y += 72;
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = SOFT;
  ctx.font = `40px ${SERIF_I}`;
  ctx.fillText("Focus planner", cx, H - 150);
  ctx.font = `30px ${SANS}`;
  ctx.fillText("focus-planner.app", cx, H - 100);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}
