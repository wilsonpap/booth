// Renders studio frames: background patterns, layered stickers, text and pictures.
import { FONTS, fontCss, loadFonts } from "./fonts.js";
import { STICKER, stickerRaster } from "./stickers.js";

export const STICKER_W = 300; // print px across a sticker at scale 1
export const IMAGE_W = 420;   // print px across a picture at scale 1

export const PATTERNS = [
  { id: "plain", label: "Plain" }, { id: "stripes", label: "Stripes" }, { id: "dots", label: "Dots" },
  { id: "gingham", label: "Gingham" }, { id: "confetti", label: "Confetti" },
];

const bitmaps = new WeakMap();
export function bitmapFor(blob) {
  if (!bitmaps.has(blob)) bitmaps.set(blob, createImageBitmap(blob));
  return bitmaps.get(blob);
}

/* load everything a frame needs before drawing synchronously */
export async function prepare(frame) {
  const jobs = [loadFonts()];
  if (frame.bg?.image) jobs.push(bitmapFor(frame.bg.image));
  for (const l of frame.layers || []) {
    if (l.type === "sticker" && STICKER[l.key]) jobs.push(stickerRaster(l.key));
    if (l.type === "image" && l.blob) jobs.push(bitmapFor(l.blob));
  }
  await Promise.all(jobs);
  // resolve the promises into a sync lookup for this draw
  const look = { stickers: {}, images: new Map(), bg: frame.bg?.image ? await bitmapFor(frame.bg.image) : null };
  for (const l of frame.layers || []) {
    if (l.type === "sticker" && STICKER[l.key]) look.stickers[l.key] = await stickerRaster(l.key);
    if (l.type === "image" && l.blob) look.images.set(l.blob, await bitmapFor(l.blob));
  }
  return look;
}

function cover(ctx, src, x, y, w, h) {
  const sw = src.width, sh = src.height, s = Math.max(w / sw, h / sh);
  const cw = w / s, ch = h / s;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, x, y, w, h);
}

/* deterministic random so confetti never shifts between renders */
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

export function drawBackground(ctx, W, H, bg, bgBitmap) {
  const u = Math.min(W, H) / 20;
  ctx.save();
  ctx.fillStyle = bg.c1; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = bg.c2;
  if (bg.type === "stripes") {
    ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 4);
    const R = Math.hypot(W, H);
    for (let x = -R; x < R; x += u * 2) ctx.fillRect(x, -R, u, R * 2);
  } else if (bg.type === "dots") {
    const s = u * 2.2, r = u * 0.42;
    for (let row = 0, y = s / 2; y < H + s; y += s * 0.87, row++) {
      for (let x = (row % 2 ? s / 2 : 0); x < W + s; x += s) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (bg.type === "gingham") {
    ctx.globalAlpha = 0.45;
    for (let x = 0; x < W; x += u * 2) ctx.fillRect(x, 0, u, H);
    for (let y = 0; y < H; y += u * 2) ctx.fillRect(0, y, W, u);
  } else if (bg.type === "confetti") {
    const rand = rng(97), n = Math.round((W * H) / (u * u * 2.2));
    const cols = [bg.c2, "#FFFFFF", bg.c2];
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate(rand() * W, rand() * H); ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = cols[i % cols.length];
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, u * 0.22, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-u * 0.14, -u * 0.36, u * 0.28, u * 0.72);
      ctx.restore();
    }
  }
  ctx.restore();
  if (bgBitmap) cover(ctx, bgBitmap, 0, 0, W, H);
}

/* text a text layer shows (bound layers follow the event settings) */
export function layerText(layer, event, no) {
  if (layer.bind === "title") return event?.title || "";
  if (layer.bind === "sub") return event?.sub || "";
  if (layer.bind === "number") return no ? `No. ${String(no).padStart(3, "0")}` : "No. 027";
  return layer.content || "";
}

/* fitted font size for a text layer: bound layers shrink to stay inside maxW */
function textMetrics(ctx, layer, text) {
  const f = FONTS[layer.font] || FONTS.modern;
  const lines = String(text).split("\n");
  let size = layer.size;
  const widest = () => { ctx.font = fontCss(layer.font, layer.bold, size); return Math.max(1, ...lines.map((l) => ctx.measureText(l).width)) * (1 + Math.max(0, -f.track)); };
  let w = widest();
  if (layer.maxW && w > layer.maxW) { size = Math.max(layer.size * 0.4, size * (layer.maxW / w)); w = widest(); }
  return { size, lines, w, h: lines.length * size * f.lh, f };
}

/* unrotated box of a layer, centred on (x, y), in print px */
export function layerBox(ctx, layer, L, event, no) {
  if (layer.type === "sticker") {
    const def = STICKER[layer.key]; if (!def) return { w: 0, h: 0 };
    const w = STICKER_W * layer.scale; return { w, h: (w * def.h) / def.w };
  }
  if (layer.type === "image") {
    if (layer.full) return { w: L.w, h: L.h };
    const w = IMAGE_W * layer.scale; return { w, h: w / (layer.ar || 1) };
  }
  const m = textMetrics(ctx, layer, layerText(layer, event, no) || " ");
  return { w: m.w, h: m.h };
}

function paperShadow(ctx, px, depth = 1) {
  ctx.shadowColor = "rgba(20, 14, 10, 0.28)";
  ctx.shadowBlur = 14 * px * depth; ctx.shadowOffsetY = 6 * px * depth; ctx.shadowOffsetX = 0;
}

function fitText(ctx, text, box, font, bold) {
  let size = box.h * 0.62;
  ctx.font = fontCss(font, bold, size);
  const w = ctx.measureText(text).width;
  if (w > box.w) size *= box.w / w;
  return size;
}

/* draw one layer; px = device pixels per print px (for shadows, which ignore the transform) */
export function drawLayer(ctx, layer, L, look, { event, no, px = 1 }) {
  ctx.save();
  if (layer.type === "image" && layer.full) {
    const bmp = look.images.get(layer.blob);
    if (bmp) cover(ctx, bmp, 0, 0, L.w, L.h);
    ctx.restore(); return;
  }
  ctx.translate(layer.x, layer.y);
  ctx.rotate(((layer.rot || 0) * Math.PI) / 180);

  if (layer.type === "sticker") {
    const def = STICKER[layer.key], r = look.stickers[layer.key];
    if (def && r) {
      const w = STICKER_W * layer.scale, f = w / r.W;
      const src = layer.cut === false ? r.plain : r.cut;
      paperShadow(ctx, px, layer.cut === false ? 0.6 : 1);
      ctx.drawImage(src, -src.width * f / 2, -src.height * f / 2, src.width * f, src.height * f);
      ctx.shadowColor = "transparent";
      if (def.text) {
        const u = w / def.w, b = def.text;
        const box = { x: (b.x - def.w / 2) * u, y: (b.y - def.h / 2) * u, w: b.w * u, h: b.h * u };
        const text = layer.text ?? b.value, font = layer.font || b.font, bold = layer.bold ?? b.bold;
        if (text) {
          const size = fitText(ctx, text, box, font, bold);
          ctx.font = fontCss(font, bold, size);
          ctx.fillStyle = layer.textColor || b.color;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + size * (font === "script" ? 0.08 : 0.04));
        }
      }
    }
  } else if (layer.type === "image") {
    const bmp = look.images.get(layer.blob);
    if (bmp) {
      const w = IMAGE_W * layer.scale, h = w / (layer.ar || bmp.width / bmp.height);
      if (layer.cut) {
        paperShadow(ctx, px);
        const e = Math.max(6, w * 0.035);
        ctx.fillStyle = "#FFFFFF"; ctx.fillRect(-w / 2 - e, -h / 2 - e, w + e * 2, h + e * 2);
        ctx.shadowColor = "transparent";
      }
      ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
    }
  } else if (layer.type === "text") {
    const text = layerText(layer, event, no);
    if (text) {
      const m = textMetrics(ctx, layer, text);
      ctx.font = fontCss(layer.font, layer.bold, m.size);
      ctx.letterSpacing = `${m.f.track * m.size}px`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const lh = m.size * m.f.lh, top = -((m.lines.length - 1) * lh) / 2;
      if (layer.outline) {
        paperShadow(ctx, px, 0.7);
        ctx.lineJoin = "round"; ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = m.size * 0.24;
        m.lines.forEach((l, i) => ctx.strokeText(l, 0, top + i * lh));
        ctx.shadowColor = "transparent";
      }
      ctx.fillStyle = layer.color;
      m.lines.forEach((l, i) => ctx.fillText(l, 0, top + i * lh));
    }
  }
  ctx.restore();
}

/* topmost layer under a print-px point (full-frame pictures are picked from the Layers list instead) */
export function hitTest(ctx, layers, L, x, y, event, no) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (l.type === "image" && l.full) continue;
    const { w, h } = layerBox(ctx, l, L, event, no);
    const a = (-(l.rot || 0) * Math.PI) / 180, dx = x - l.x, dy = y - l.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    const slop = 18;
    if (Math.abs(lx) <= w / 2 + slop && Math.abs(ly) <= h / 2 + slop) return l.id;
  }
  return null;
}
