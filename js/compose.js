// Composes finished photos: layout geometry, frames, print sheets and templates.
import { PAPERS } from "./papers.js";
import { loadFonts } from "./fonts.js";
import { prepare, drawBackground, drawLayer } from "./frame-art.js";

const FONT = '"Bricolage Grotesque", -apple-system, system-ui, sans-serif';

/* print sizes at 300 dpi.
   strip: 2×6 in portrait, 3 photos, pennants across the top, message at the foot.
   grid:  6×4 in landscape, four equal tiles filling the print; three photos and one message tile
          (bottom-left or bottom-right, set by the host) that carries the pennants and wording. */
const STRIP = {
  w: 600, h: 1800, shots: 3,
  slots: [0, 1, 2].map((i) => ({ x: 36, y: 118 + i * 420, w: 528, h: 396 })),
  text: { x: 36, y: 1354, w: 528, h: 446 },
  flags: 6, titleMax: 92, titleMin: 50,
};
const GUTTER = 24;
export function geometry(layout, textPos = "right") {
  if (layout !== "grid") return STRIP;
  const W = 1800, H = 1200, g = GUTTER;
  const w = (W - 3 * g) / 2, h = (H - 3 * g) / 2; // 864 × 564 tiles
  const tiles = [[g, g], [2 * g + w, g], [g, 2 * g + h], [2 * g + w, 2 * g + h]].map(([x, y]) => ({ x, y, w, h }));
  const ti = textPos === "left" ? 2 : 3;
  const tile = tiles[ti];
  return {
    w: W, h: H, shots: 3,
    slots: tiles.filter((_, i) => i !== ti),
    textTile: tile,
    text: { x: tile.x + 48, y: tile.y + 118, w: tile.w - 96, h: tile.h - 118 - 20 },
    flags: 6, titleMax: 112, titleMin: 60,
  };
}
export const LAYOUTS = { strip: STRIP, grid: geometry("grid") };

export async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`800 80px ${FONT}`),
      document.fonts.load(`500 40px ${FONT}`),
      document.fonts.load(`600 28px ${FONT}`),
      loadFonts(),
    ]);
  } catch { /* fall back to system face in the canvas */ }
}

function cover(ctx, src, x, y, w, h) {
  const sw = src.width || src.videoWidth, sh = src.height || src.videoHeight;
  const s = Math.max(w / sw, h / sh);
  const cw = w / s, ch = h / s;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, x, y, w, h);
}

/* the pennant cord along the top edge */
export function drawPennants(ctx, width, count, colors, cordColor, top = 26, bottom = Infinity) {
  // flags must hang clear of the first row of photos
  const sag = Math.min(46, width * 0.05, (bottom - top) * 0.22);
  const at = (t) => {
    const x = t * width;
    const y = top + 4 * sag * t * (1 - t);
    return { x, y };
  };
  ctx.save();
  ctx.strokeStyle = cordColor; ctx.lineWidth = Math.max(3, width / 260); ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) { const p = at(i / 40); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
  ctx.stroke();
  const fh = Math.min((width / count) * 0.62 * 1.12, bottom - top - sag - 4), fw = fh / 1.12;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const a = at(t - (fw / 2) / width), b = at(t + (fw / 2) / width), m = at(t);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(m.x, m.y + fh); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function fitLines(ctx, text, weight, maxSize, minSize, maxWidth) {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) return { size, lines: [text] };
  }
  // two lines at the minimum size, split at the most balanced space
  ctx.font = `${weight} ${minSize}px ${FONT}`;
  const words = text.split(/\s+/);
  let best = [text], bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    if (/^[·•|–—\-&+]$/.test(words[i])) continue; // never start a line with a separator
    const l = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const w = Math.max(...l.map((s) => ctx.measureText(s).width));
    if (w < bestW) { bestW = w; best = l; }
  }
  let size = minSize;
  while (size > 24 && Math.max(...best.map((s) => (ctx.font = `${weight} ${size}px ${FONT}`, ctx.measureText(s).width))) > maxWidth) size -= 2;
  return { size, lines: best };
}

function drawText(ctx, L, { title, sub, ink, subInk, no, showNo }) {
  const box = L.text;
  const cx = box.x + box.w / 2;
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const t = title?.trim() ? fitLines(ctx, title.trim(), 800, L.titleMax, L.titleMin, box.w) : null;
  const subSize = Math.round(L.titleMax * 0.4);
  const s = sub?.trim() ? fitLines(ctx, sub.trim(), 500, subSize, Math.round(subSize * 0.75), box.w) : null;
  const lineH = t ? t.size * 0.98 : 0;
  const sLineH = s ? s.size * 1.25 : 0;
  const gap = t && s ? s.size * 0.45 : 0;
  const blockH = (t ? lineH * t.lines.length : 0) + gap + (s ? sLineH * s.lines.length : 0);
  let y = box.y + (box.h - (showNo ? 60 : 0) - blockH) / 2;
  if (t) {
    ctx.fillStyle = ink;
    ctx.font = `800 ${t.size}px ${FONT}`;
    ctx.letterSpacing = `${-0.03 * t.size}px`;
    t.lines.forEach((line, i) => ctx.fillText(line, cx, y + t.size * 0.82 + i * lineH));
    y += lineH * t.lines.length + gap;
  }
  if (s) {
    ctx.letterSpacing = "0px";
    ctx.fillStyle = subInk;
    ctx.font = `500 ${s.size}px ${FONT}`;
    s.lines.forEach((line, i) => ctx.fillText(line, cx, y + s.size * 0.85 + i * sLineH));
  }
  if (showNo && no) {
    ctx.letterSpacing = `${0.04 * 28}px`;
    ctx.fillStyle = subInk;
    ctx.font = `600 ${Math.round(L.titleMax * 0.3)}px ${FONT}`;
    ctx.fillText(`No. ${String(no).padStart(3, "0")}`, cx, box.y + box.h - 36);
  }
  ctx.restore();
}

function placeholder(ctx, s, i) {
  ctx.fillStyle = "#BDBAB5";
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = "#5E5A55";
  ctx.font = `600 ${Math.round(s.w / 12)}px ${FONT}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`Photo ${i + 1}`, s.x + s.w / 2, s.y + s.h / 2);
}

const bitmapCache = new WeakMap();
async function bitmapFor(blob) {
  if (!bitmapCache.has(blob)) bitmapCache.set(blob, createImageBitmap(blob));
  return bitmapCache.get(blob);
}

/* one photo in its slot, with the frame's edge style */
function drawSlot(ctx, src, s, i, style, unit) {
  ctx.save();
  let { x, y, w, h } = s;
  if (style === "border") {
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(x, y, w, h);
    const b = Math.round(unit * 0.4); x += b; y += b; w -= b * 2; h -= b * 2;
  }
  if (style === "rounded") { ctx.beginPath(); ctx.roundRect(x, y, w, h, unit * 0.7); ctx.clip(); }
  src ? cover(ctx, src, x, y, w, h) : placeholder(ctx, { x, y, w, h }, i);
  ctx.restore();
}

/**
 * Render a finished photo.
 * frame: {kind:'paper'} | {kind:'design', …} | {kind:'image', image, place} (older frames)
 *      | {kind:'studio', layout, textPos, bg:{type,c1,c2,image}, photoStyle, layers:[…]}
 * photos: array of canvases, or null for previews (grey placeholders)
 * scale/target: render smaller into an existing canvas (studio preview)
 */
export async function compose({ layout, photos, frame, paperId, event, no, textPos, scale = 1, target = null }) {
  await fontsReady();
  const L = geometry(layout, frame?.textPos || textPos);
  const paper = PAPERS[paperId] || PAPERS.streamer;
  const look = frame?.kind === "studio" ? await prepare(frame) : null;
  const c = target || document.createElement("canvas");
  c.width = Math.round(L.w * scale); c.height = Math.round(L.h * scale);
  const ctx = c.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const unit = Math.min(L.w, L.h) / 20;

  if (frame?.kind === "studio") {
    const layers = frame.layers || [];
    const opts = { event, no, px: scale };
    drawBackground(ctx, L.w, L.h, frame.bg, look.bg);
    layers.filter((l) => l.under).forEach((l) => drawLayer(ctx, l, L, look, opts));
    L.slots.forEach((s, i) => drawSlot(ctx, photos?.[i], s, i, frame.photoStyle, unit));
    layers.filter((l) => !l.under).forEach((l) => drawLayer(ctx, l, L, look, opts));
    return c;
  }

  const drawPhotos = () => L.slots.forEach((s, i) => (photos?.[i] ? cover(ctx, photos[i], s.x, s.y, s.w, s.h) : placeholder(ctx, s, i)));

  if (frame?.kind === "image" && frame.image) {
    const bmp = await bitmapFor(frame.image);
    if (frame.place === "under") {
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, L.w, L.h);
      drawPhotos();
      cover(ctx, bmp, 0, 0, L.w, L.h);
    } else {
      cover(ctx, bmp, 0, 0, L.w, L.h);
      drawPhotos();
    }
    return c;
  }

  const design = frame?.kind === "design" ? frame : null;
  const ground = design?.ground || paper.ground;
  const ink = design?.ink || paper.text;
  const subInk = design ? ink : paper.sub;
  const useEvent = !design || design.useEvent;
  const title = useEvent ? event.title : design.title;
  const sub = useEvent ? event.sub : design.sub;

  ctx.fillStyle = ground; ctx.fillRect(0, 0, L.w, L.h);
  if (!design || design.flags) {
    const colors = paper.flags.filter((f) => f.toLowerCase() !== ground.toLowerCase());
    const cord = design ? ink : paper.cord;
    if (L.textTile) { // the string hangs across the message tile
      ctx.save(); ctx.translate(L.textTile.x, L.textTile.y);
      drawPennants(ctx, L.textTile.w, L.flags, colors, cord, 16, L.text.y - L.textTile.y - 8);
      ctx.restore();
    } else {
      drawPennants(ctx, L.w, L.flags, colors, cord, 22, L.slots[0].y - 10);
    }
  }
  drawPhotos();
  drawText(ctx, L, { title, sub, ink, subInk, no, showNo: !design || design.number });
  return c;
}

export const toBlob = (canvas, type = "image/jpeg", q = 0.92) =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image"))), type, q));

/* 4×6 print sheet: a strip prints twice side by side (cut down the middle) */
export async function printSheet(blob, layout) {
  if (layout !== "strip") return blob;
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 1800;
  const ctx = c.getContext("2d");
  ctx.drawImage(bmp, 0, 0, 600, 1800);
  ctx.drawImage(bmp, 600, 0, 600, 1800);
  return toBlob(c);
}

/* design template: transparent windows where photos sit, guides elsewhere */
export async function template(layout, textPos) {
  await fontsReady();
  const L = geometry(layout, textPos);
  const c = document.createElement("canvas");
  c.width = L.w; c.height = L.h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ECEAE6"; ctx.fillRect(0, 0, L.w, L.h);
  // caption sits in the title area, wrapped to its width
  const notes = ["Frame template", `${L.w} × ${L.h} px · ${layout === "strip" ? "2 × 6 in" : "6 × 4 in"}`, "Keep the windows clear:", "photos show through them"];
  const size = Math.round(L.text.w / 13);
  ctx.fillStyle = "#6B665F"; ctx.textAlign = "center";
  notes.forEach((line, i) => {
    ctx.font = `${i ? 500 : 700} ${size}px ${FONT}`;
    ctx.fillText(line, L.text.x + L.text.w / 2, L.text.y + L.text.h / 2 + (i - 1.5) * size * 1.4, L.text.w);
  });
  L.slots.forEach((s, i) => {
    ctx.clearRect(s.x, s.y, s.w, s.h);
    ctx.strokeStyle = "#D3381F"; ctx.lineWidth = 3; ctx.setLineDash([14, 10]);
    ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
    ctx.setLineDash([]);
    ctx.fillStyle = "#D3381F"; ctx.font = `700 ${Math.round(s.w / 14)}px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText(`Photo ${i + 1} · ${s.w} × ${s.h}`, s.x + s.w / 2, s.y + s.h / 2);
    ctx.textBaseline = "alphabetic";
  });
  return toBlob(c, "image/png");
}
