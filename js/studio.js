// Frame studio: a layered frame designer (background, stickers, text, pictures) for the host.
import { compose, geometry, template, toBlob } from "./compose.js";
import { PAPERS, readableOn } from "./papers.js";
import { FONTS, FONT_KEYS, hasBold } from "./fonts.js";
import { STICKERS, STICKER, THEMES, stickerThumb } from "./stickers.js";
import { PATTERNS, layerBox, hitTest, STICKER_W, IMAGE_W } from "./frame-art.js";
import { iconSvg, hydrateIcons } from "./icons.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = (f) => ({ ...f, bg: { ...f.bg }, layers: f.layers.map((l) => ({ ...l })) });
const measure = document.createElement("canvas").getContext("2d");

export const SWATCHES = [
  "#FFFFFF", "#F4EFE6", "#E6E1DA", "#8C847C", "#57504A", "#1F1A17",
  "#D3381F", "#E8563C", "#F7A1B5", "#F2C4C0", "#7A2E4F", "#3A1420",
  "#F6B320", "#E2BE62", "#FFF1C9", "#56715B", "#8FAE8F", "#2F4A37",
  "#1E8C8A", "#3FB8AF", "#9FD3E6", "#1D2B53", "#5B6CA8", "#C9B6E4",
];

let st = null; // studio session
const G = () => geometry(st.frame.layout, st.frame.textPos);
const sel = () => st?.frame.layers.find((l) => l.id === st.sel) || null;
const unit = () => { const g = G(); return Math.min(g.w, g.h) / 20; };

/* ---------------- frame models ---------------- */
function messageArea(g) {
  return g.textTile ? { x: g.textTile.x + 24, y: g.textTile.y + 12, w: g.textTile.w - 48, h: g.textTile.h - 24 } : g.text;
}
function eventLayers(f, p) {
  const g = geometry(f.layout, f.textPos), A = messageArea(g), T = g.titleMax;
  const bw = Math.min(A.w * 0.8, (A.h * 0.3) / 0.375);
  const ty = A.y + A.h * 0.52;
  return [
    { id: uid(), type: "sticker", key: "bunting", cut: false, x: A.x + A.w / 2, y: A.y + 6 + (bw * 0.375) / 2, scale: bw / STICKER_W, rot: 0 },
    { id: uid(), type: "text", bind: "title", font: "modern", bold: true, size: Math.round(T * 0.85), maxW: A.w * 0.94, color: p.text, outline: false, x: A.x + A.w / 2, y: ty, rot: 0 },
    { id: uid(), type: "text", bind: "sub", font: "modern", bold: false, size: Math.round(T * 0.36), maxW: A.w * 0.94, color: p.sub, outline: false, x: A.x + A.w / 2, y: ty + T * 0.82, rot: 0 },
    { id: uid(), type: "text", bind: "number", font: "modern", bold: true, size: Math.round(T * 0.26), color: p.sub, outline: false, x: A.x + A.w / 2, y: A.y + A.h - T * 0.3, rot: 0 },
  ];
}
export function newStudioFrame(env, blank = false) {
  const p = PAPERS[env.paperId] || PAPERS.streamer;
  const f = {
    id: `f${Date.now().toString(36)}`, kind: "studio", name: blank ? "My uploaded frame" : `${p.name} studio frame`,
    layout: env.layout, textPos: env.gridText,
    bg: { type: "plain", c1: blank ? "#FFFFFF" : p.ground, c2: p.flags[0], image: null },
    photoStyle: "square", layers: [],
  };
  if (!blank) f.layers = eventLayers(f, p);
  return f;
}
/* older frames open in the studio as their studio equivalent */
export function toStudio(f, env) {
  if (f.kind === "studio") return clone(f);
  const base = newStudioFrame({ ...env, layout: f.layout || env.layout }, f.kind === "image");
  base.id = f.id; base.name = f.name || base.name;
  if (f.kind === "design") {
    base.bg.c1 = f.ground;
    base.layers.forEach((l) => { if (l.type === "text") l.color = f.ink; if (l.key === "bunting") l.flagsOff = !f.flags; });
    base.layers = base.layers.filter((l) => !l.flagsOff && !(l.bind === "number" && !f.number));
    if (!f.useEvent) base.layers.forEach((l) => { if (l.bind === "title" || l.bind === "sub") { l.content = l.bind === "title" ? f.title : f.sub; delete l.bind; } });
  } else if (f.kind === "image" && f.image) {
    const g = geometry(base.layout, base.textPos);
    if (f.place === "under") base.layers.push({ id: uid(), type: "image", full: true, blob: f.image, x: g.w / 2, y: g.h / 2, scale: 1, rot: 0, ar: g.w / g.h });
    else base.bg.image = f.image;
  }
  return base;
}

/* ---------------- open / close ---------------- */
export function openStudio(frame, { env, mode = "design", onDone, onDelete }) {
  st = {
    frame: frame ? toStudio(frame, env) : newStudioFrame(env, mode === "upload"),
    isNew: !frame, sel: null, tab: mode === "upload" ? "images" : "frame", theme: "all",
    undo: [], redo: [], env, onDone, onDelete, editing: false, filePurpose: null, scale: 0.5,
  };
  if (mode === "upload") pickFile("full"); // must run inside the host's tap
  $("stTitle").textContent = frame ? "Edit frame" : "Frame studio";
  env.setScreen("studio");
  renderAll();
  requestAnimationFrame(() => { layoutStage(); scheduleRender(); });
}
function close(result) {
  const done = st.onDone; st = null; $("stSel").hidden = true;
  done(result);
}

/* ---------------- history ---------------- */
function checkpoint() {
  st.undo.push(clone(st.frame));
  if (st.undo.length > 60) st.undo.shift();
  st.redo = [];
  paintHistory();
}
function paintHistory() { $("stUndo").disabled = !st.undo.length; $("stRedo").disabled = !st.redo.length; }
function travel(from, to) {
  if (!from.length) return;
  to.push(clone(st.frame));
  st.frame = from.pop();
  if (!sel()) st.sel = null;
  renderAll(); layoutStage(); scheduleRender();
}

/* ---------------- stage ---------------- */
function layoutStage() {
  if (!st) return;
  const wrap = $("stStageWrap"), g = G();
  const availW = wrap.clientWidth - 8, availH = wrap.clientHeight - $("stStageHelp").offsetHeight - 20;
  const fit = Math.max(0.05, Math.min(availW / g.w, availH / g.h));
  const cv = $("stCanvas"), stage = $("stStage");
  stage.style.width = `${Math.floor(g.w * fit)}px`; stage.style.height = `${Math.floor(g.h * fit)}px`;
  cv.style.width = "100%"; cv.style.height = "100%";
  st.scale = Math.min(1, fit * (window.devicePixelRatio || 1));
}
let rendering = false, dirty = false;
function scheduleRender() {
  dirty = true;
  if (!rendering) requestAnimationFrame(doRender);
}
async function doRender() {
  if (!st || !dirty) return;
  dirty = false; rendering = true;
  try {
    await compose({ layout: st.frame.layout, photos: null, frame: st.frame, paperId: st.env.paperId, event: st.env.event, no: 27, scale: st.scale, target: $("stCanvas") });
  } catch (e) { console.error(e); }
  rendering = false;
  updateSel();
  if (dirty) requestAnimationFrame(doRender);
}
function updateSel() {
  const box = $("stSel"), l = sel();
  if (!st || !l) { box.hidden = true; return; }
  const g = G(), k = $("stStage").clientWidth / g.w;
  const { w, h } = layerBox(measure, l, g, st.env.event, 27);
  box.hidden = false;
  box.classList.toggle("is-full", !!l.full);
  box.style.width = `${w * k}px`; box.style.height = `${h * k}px`;
  box.style.transform = l.full ? "none" : `translate(${l.x * k - (w * k) / 2}px, ${l.y * k - (h * k) / 2}px) rotate(${l.rot || 0}deg)`;
}
function toPrint(e) {
  const r = $("stStage").getBoundingClientRect(), g = G();
  return { x: ((e.clientX - r.left) / r.width) * g.w, y: ((e.clientY - r.top) / r.height) * g.h };
}
const sizeOf = (l) => (l.type === "text" ? l.size : l.scale);
function setSize(l, v) {
  if (l.type === "text") l.size = Math.round(Math.max(12, Math.min(600, v)));
  else l.scale = Math.max(0.08, Math.min(8, v));
}
const normDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

const pointers = new Map();
let gesture = null;
function onStageDown(e) {
  if (!st || e.target.closest(".sel-handle, .sel-del")) return;
  $("stStage").setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, toPrint(e));
  if (pointers.size === 1) {
    const p = toPrint(e), g = G();
    const id = hitTest(measure, st.frame.layers, g, p.x, p.y, st.env.event, 27);
    if (id !== st.sel) { st.sel = id; renderInspector(); }
    const l = sel();
    gesture = l && !l.full ? { type: "drag", p0: p, x0: l.x, y0: l.y, saved: false } : null;
    updateSel();
  } else if (pointers.size === 2 && sel() && !sel().full) {
    const [a, b] = [...pointers.values()], l = sel();
    gesture = { type: "pinch", d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), s0: sizeOf(l), r0: l.rot || 0, saved: false };
  }
}
function onStageMove(e) {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, toPrint(e));
  const l = sel(); if (!l) return;
  if (!gesture.saved) { checkpoint(); gesture.saved = true; }
  const g = G();
  if (gesture.type === "drag") {
    const p = toPrint(e);
    l.x = Math.max(0, Math.min(g.w, gesture.x0 + p.x - gesture.p0.x));
    l.y = Math.max(0, Math.min(g.h, gesture.y0 + p.y - gesture.p0.y));
  } else if (gesture.type === "pinch" && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    setSize(l, (gesture.s0 * Math.hypot(b.x - a.x, b.y - a.y)) / Math.max(1, gesture.d0));
    l.rot = Math.round(normDeg(gesture.r0 + ((Math.atan2(b.y - a.y, b.x - a.x) - gesture.a0) * 180) / Math.PI));
  }
  updateSel(); scheduleRender();
}
function onStageUp(e) {
  pointers.delete(e.pointerId);
  if (pointers.size === 0) { if (gesture?.saved) renderInspector(); gesture = null; }
  else if (gesture?.type === "pinch") gesture = null; // lifting one finger ends the pinch
}
/* corner handle: drag to resize and turn around the layer's centre */
function onHandleDown(e) {
  e.stopPropagation();
  const l = sel(); if (!l || l.full) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  const p = toPrint(e);
  gesture = { type: "handle", d0: Math.hypot(p.x - l.x, p.y - l.y), a0: Math.atan2(p.y - l.y, p.x - l.x), s0: sizeOf(l), r0: l.rot || 0, saved: false };
}
function onHandleMove(e) {
  if (gesture?.type !== "handle") return;
  const l = sel(); if (!l) return;
  if (!gesture.saved) { checkpoint(); gesture.saved = true; }
  const p = toPrint(e);
  setSize(l, (gesture.s0 * Math.hypot(p.x - l.x, p.y - l.y)) / Math.max(1, gesture.d0));
  l.rot = Math.round(normDeg(gesture.r0 + ((Math.atan2(p.y - l.y, p.x - l.x) - gesture.a0) * 180) / Math.PI));
  updateSel(); scheduleRender();
}
function onHandleUp() { if (gesture?.type === "handle") { if (gesture.saved) renderInspector(); gesture = null; } }

/* ---------------- layers ---------------- */
function addLayer(l) {
  checkpoint();
  st.frame.layers.push(l);
  st.sel = l.id;
  renderAll(); scheduleRender();
}
/* new layers land on a rotating set of spots so they never stack on one another */
const SPOTS = [[0.5, 0.5], [0.24, 0.28], [0.76, 0.28], [0.24, 0.72], [0.76, 0.72], [0.5, 0.18], [0.5, 0.82], [0.12, 0.5], [0.88, 0.5]];
function centre() {
  const g = G(), [fx, fy] = SPOTS[st.frame.layers.length % SPOTS.length], j = () => (Math.random() - 0.5) * unit();
  return { x: g.w * fx + j(), y: g.h * fy + j() };
}
function addSticker(key) {
  addLayer({ id: uid(), type: "sticker", key, cut: true, ...centre(), scale: unit() * 0.02, rot: Math.round((Math.random() - 0.5) * 16) });
}
function addText(kind) {
  const g = G(), A = messageArea(g), T = g.titleMax;
  const base = { id: uid(), type: "text", font: "modern", bold: kind !== "sub", outline: false, rot: 0, ...centre() };
  if (kind === "title") Object.assign(base, { bind: "title", size: Math.round(T * 0.85), maxW: A.w * 0.94, color: readableOn(st.frame.bg.c1) });
  else if (kind === "sub") Object.assign(base, { bind: "sub", size: Math.round(T * 0.36), maxW: A.w * 0.94, color: readableOn(st.frame.bg.c1) });
  else if (kind === "number") Object.assign(base, { bind: "number", size: Math.round(T * 0.26), color: readableOn(st.frame.bg.c1) });
  else Object.assign(base, { content: "Your text", size: Math.round(unit() * 1.8), color: readableOn(st.frame.bg.c1) });
  addLayer(base);
}
function layerLabel(l) {
  if (l.type === "sticker") return STICKER[l.key]?.label || "Sticker";
  if (l.type === "image") return l.full ? "Full-frame design" : "Picture";
  if (l.bind === "title") return "Event title";
  if (l.bind === "sub") return "Second line";
  if (l.bind === "number") return "Photo number";
  const t = (l.content || "Text").replace(/\s+/g, " ").trim();
  return t.length > 22 ? `${t.slice(0, 22)}…` : t;
}
function move(id, dir) {
  const ls = st.frame.layers, i = ls.findIndex((l) => l.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= ls.length) return;
  checkpoint(); [ls[i], ls[j]] = [ls[j], ls[i]];
  renderAll(); scheduleRender();
}

/* ---------------- pictures ---------------- */
function pickFile(purpose) {
  st.filePurpose = purpose;
  const input = $("stFile"); input.value = "";
  input.click();
}
async function importImage(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext("2d"); x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let alpha = false;
  for (let i = 3; i < d.length; i += 4 * 29) if (d[i] < 250) { alpha = true; break; }
  const blob = await toBlob(c, alpha ? "image/png" : "image/jpeg", 0.9);
  return { blob, ar: c.width / c.height, alpha };
}
async function onFile(e) {
  const file = e.target.files?.[0];
  if (!file || !st) return;
  try {
    const img = await importImage(file);
    const g = G();
    if (st.filePurpose === "bg") { checkpoint(); st.frame.bg.image = img.blob; renderAll(); scheduleRender(); }
    else if (st.filePurpose === "full") {
      if (img.alpha) addLayer({ id: uid(), type: "image", full: true, blob: img.blob, x: g.w / 2, y: g.h / 2, scale: 1, rot: 0, ar: img.ar });
      else { checkpoint(); st.frame.bg.image = img.blob; renderAll(); scheduleRender(); st.env.toast("No see-through areas found, so the image is now the background behind the photos."); }
      if (Math.abs(img.ar - g.w / g.h) / (g.w / g.h) > 0.03) st.env.toast(`The image's shape differs from the ${g.w} × ${g.h} frame, so its edges are trimmed. The template gives an exact fit.`);
    } else {
      const w = Math.min(g.w, g.h) * 0.45;
      addLayer({ id: uid(), type: "image", blob: img.blob, ar: img.ar, cut: !img.alpha, ...centre(), scale: w / IMAGE_W, rot: 0 });
    }
  } catch { st.env.toast("That file isn't an image this iPad can open. Try a PNG or JPEG."); }
}

/* ---------------- panel ---------------- */
function swatchRow(act, current, label) {
  return `<div class="swatches swatches-sm" role="radiogroup" aria-label="${esc(label)}">${SWATCHES.map((c) =>
    `<button type="button" class="swatch" role="radio" data-act="${act}" data-v="${c}" aria-label="${c}" aria-checked="${String(c.toLowerCase() === String(current).toLowerCase())}"><span class="swatch-chip" style="background:${c}"></span></button>`).join("")}
    <label class="inline-color"><input type="color" data-act="${act}" value="${current || "#FFFFFF"}"><span>Any colour</span></label></div>`;
}
const seg = (act, items, current, label) =>
  `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${items.map(([v, t]) => `<button type="button" role="radio" data-act="${act}" data-v="${v}" aria-checked="${String(v === current)}">${t}</button>`).join("")}</div>`;

function paneFrame() {
  const f = st.frame;
  return `
    <label class="field"><span>Frame name</span><input type="text" data-fprop="name" maxlength="30" value="${esc(f.name)}" autocomplete="off"></label>
    <div class="field"><span>Layout</span>${seg("layout", [["strip", "Photo strip"], ["grid", "2×2 grid"]], f.layout, "Layout")}</div>
    ${f.layout === "grid" ? `<div class="field"><span>Message tile</span>${seg("textPos", [["left", "Bottom left"], ["right", "Bottom right"]], f.textPos, "Message tile")}</div>` : ""}
    <div class="field"><span>Photo edges</span>${seg("photoStyle", [["square", "Square"], ["rounded", "Rounded"], ["border", "White border"]], f.photoStyle, "Photo edges")}</div>
    <div class="field"><span>Background</span>${seg("pattern", PATTERNS.map((p) => [p.id, p.label]), f.bg.type, "Background pattern")}</div>
    <div class="field"><span>${f.bg.type === "plain" ? "Colour" : "Main colour"}</span>${swatchRow("c1", f.bg.c1, "Background colour")}</div>
    ${f.bg.type !== "plain" ? `<div class="field"><span>Pattern colour</span>${swatchRow("c2", f.bg.c2, "Pattern colour")}</div>` : ""}
    <div class="field"><span>Background picture</span><div class="row-actions">
      <button type="button" class="capsule capsule-alt" data-act="pick-bg">${iconSvg("image")}${f.bg.image ? "Replace picture" : "Use a picture"}</button>
      ${f.bg.image ? `<button type="button" class="capsule capsule-quiet" data-act="clear-bg">Remove picture</button>` : ""}</div>
      <p class="help">The picture fills the frame behind the photos. Patterns and colours show only where there's no picture.</p></div>
    ${st.isNew ? "" : `<button type="button" class="capsule capsule-danger" data-act="delete-frame">${iconSvg("trash")}<span>Delete this frame</span></button>`}`;
}
function paneStickers() {
  const list = STICKERS.filter((s) => st.theme === "all" || s.theme === st.theme);
  return `<div class="chips" role="radiogroup" aria-label="Sticker theme">${THEMES.map((t) => `<button type="button" role="radio" data-act="theme" data-v="${t.id}" aria-checked="${String(t.id === st.theme)}">${t.label}</button>`).join("")}</div>
    <div class="sticker-grid">${list.map((s) => `<button type="button" class="sticker-pick" data-act="add-sticker" data-v="${s.key}" aria-label="Add ${esc(s.label)}"><img alt="" data-thumb="${s.key}"><span>${esc(s.label)}</span></button>`).join("")}</div>
    <p class="help">Tap a sticker to add it. Banners and bubbles have their own words you can change.</p>`;
}
function paneText() {
  return `<div class="text-adds">
      <button type="button" class="capsule capsule-alt" data-act="add-text" data-v="title">${iconSvg("text")}Event title</button>
      <button type="button" class="capsule capsule-alt" data-act="add-text" data-v="sub">${iconSvg("text")}Second line</button>
      <button type="button" class="capsule capsule-alt" data-act="add-text" data-v="number">${iconSvg("text")}Photo number</button>
      <button type="button" class="capsule" data-act="add-text" data-v="custom">${iconSvg("plus")}Your own words</button></div>
    <p class="help">Event title, second line and photo number fill in from Host settings, so one frame works for every event.</p>
    <div class="font-samples">${FONT_KEYS.map((k) => `<p style="font-family:${FONTS[k].family};font-weight:${FONTS[k].bold}">${FONTS[k].label}: Maya turns 7</p>`).join("")}</div>`;
}
function paneImages() {
  const g = G();
  return `<div class="text-adds">
      <button type="button" class="capsule" data-act="pick-layer">${iconSvg("image")}Add a picture or logo</button>
      <button type="button" class="capsule capsule-alt" data-act="pick-full">${iconSvg("upload")}Add a full-frame design</button></div>
    <p class="help">A <b>picture or logo</b> becomes a layer you can move, size and turn. A <b>full-frame design</b> covers the whole ${g.w} × ${g.h} frame; make it a PNG with see-through windows where the photos go.</p>
    <p class="help"><button type="button" class="link" data-act="template">Download the template</button> to design one elsewhere with the photo windows marked.</p>`;
}
function paneLayers() {
  const ls = [...st.frame.layers].reverse();
  if (!ls.length) return `<p class="empty">No layers yet. Add stickers, text or pictures from the other tabs.</p>`;
  return `<p class="help">Top of the list is in front.</p><ol class="layer-list">${ls.map((l) => `
    <li class="${l.id === st.sel ? "is-sel" : ""}">
      <button type="button" class="layer-name" data-act="select" data-id="${l.id}">${esc(layerLabel(l))}${l.under ? ' <em>behind photos</em>' : ""}</button>
      <button type="button" class="icon-btn" data-act="fwd" data-id="${l.id}" aria-label="Bring ${esc(layerLabel(l))} forward">${iconSvg("up")}</button>
      <button type="button" class="icon-btn" data-act="back" data-id="${l.id}" aria-label="Send ${esc(layerLabel(l))} back">${iconSvg("down")}</button>
    </li>`).join("")}</ol>`;
}
function renderPane() {
  const panes = { frame: paneFrame, stickers: paneStickers, text: paneText, images: paneImages, layers: paneLayers };
  $("stPane").innerHTML = panes[st.tab]();
  $("stTabs").querySelectorAll('[role="tab"]').forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === st.tab)));
  $("stPane").querySelectorAll("img[data-thumb]").forEach(async (img) => { img.src = await stickerThumb(img.dataset.thumb); });
}

function renderInspector() {
  const box = $("stInspector"), l = sel();
  if (!l) { box.hidden = true; box.innerHTML = ""; updateSel(); return; }
  const def = l.type === "sticker" ? STICKER[l.key] : null;
  const textCap = l.type === "text" || def?.text;
  const font = l.type === "text" ? l.font : (l.font || def?.text?.font);
  const bold = l.type === "text" ? l.bold : (l.bold ?? def?.text?.bold);
  const color = l.type === "text" ? l.color : (l.textColor || def?.text?.color);
  const g = G();
  const sizeRange = l.type === "text" ? [12, Math.round(g.titleMax * 2.6), 1] : [0.08, 6, 0.01];
  let html = `<div class="insp-head"><h3>${esc(layerLabel(l))}</h3><button type="button" class="capsule capsule-quiet" data-act="deselect">Done</button></div>`;
  if (l.full) {
    html += `<p class="help">Covers the whole frame. Its see-through areas show the photos.</p>
      <div class="row-actions"><button type="button" class="capsule capsule-alt" data-act="to-bg">Use as background instead</button></div>`;
  } else {
    if (textCap) {
      if (l.bind) {
        html += `<p class="help">Shows the event's ${l.bind === "title" ? "title" : l.bind === "sub" ? "second line" : "photo number"}, which you set in Host settings.</p>
          ${l.bind !== "number" ? `<button type="button" class="link" data-act="unbind">Type my own words instead</button>` : ""}`;
      } else {
        html += `<label class="field"><span>Words</span><textarea data-prop="${l.type === "text" ? "content" : "text"}" rows="2" maxlength="80">${esc(l.type === "text" ? l.content : (l.text ?? def.text.value))}</textarea></label>`;
      }
      html += `<div class="field"><span>Lettering</span><div class="font-pick">${FONT_KEYS.map((k) =>
        `<button type="button" data-act="font" data-v="${k}" aria-pressed="${String(k === font)}" style="font-family:${FONTS[k].family};font-weight:${FONTS[k].bold}">${FONTS[k].label}</button>`).join("")}</div></div>`;
      if (hasBold(font)) html += `<label class="toggle"><input type="checkbox" data-prop="bold" ${bold ? "checked" : ""}><span>Bold</span></label>`;
      html += `<div class="field"><span>Text colour</span>${swatchRow("color", color, "Text colour")}</div>`;
      if (l.type === "text") html += `<label class="toggle"><input type="checkbox" data-prop="outline" ${l.outline ? "checked" : ""}><span>White cut-out edge</span></label>`;
    }
    html += `<label class="field"><span>Size</span><input type="range" data-prop="size" min="${sizeRange[0]}" max="${sizeRange[1]}" step="${sizeRange[2]}" value="${sizeOf(l)}"></label>
      <label class="field"><span>Turn</span><input type="range" data-prop="rot" min="-180" max="180" step="1" value="${l.rot || 0}"></label>`;
    if (l.type !== "text") html += `<label class="toggle"><input type="checkbox" data-prop="cut" ${l.cut !== false ? "checked" : ""}><span>White cut-out edge</span></label>`;
    html += `<label class="toggle"><input type="checkbox" data-prop="under" ${l.under ? "checked" : ""}><span>Behind the photos</span></label>`;
  }
  html += `<div class="insp-actions">
      <button type="button" class="icon-btn" data-act="fwd" aria-label="Bring forward">${iconSvg("up")}</button>
      <button type="button" class="icon-btn" data-act="back" aria-label="Send back">${iconSvg("down")}</button>
      ${l.full ? "" : `<button type="button" class="icon-btn" data-act="dup" aria-label="Duplicate">${iconSvg("copy")}</button>`}
      <button type="button" class="icon-btn icon-danger" data-act="del" aria-label="Delete">${iconSvg("trash")}</button></div>`;
  box.innerHTML = html;
  box.hidden = false;
  updateSel();
}
function renderAll() { renderPane(); renderInspector(); paintHistory(); }

/* ---------------- panel actions ---------------- */
function remap(oldG, newG) {
  st.frame.layers.forEach((l) => {
    if (l.full) { l.x = newG.w / 2; l.y = newG.h / 2; return; }
    l.x = (l.x / oldG.w) * newG.w; l.y = (l.y / oldG.h) * newG.h;
    if (l.maxW) l.maxW = messageArea(newG).w * 0.94; // bound event text stays inside the new message area
  });
}
async function onPanelClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b || !st || b.tagName === "INPUT") return;
  const a = b.dataset.act, v = b.dataset.v, f = st.frame;
  const target = b.dataset.id ? f.layers.find((l) => l.id === b.dataset.id) : sel();
  switch (a) {
    case "layout": if (v !== f.layout) { checkpoint(); const o = G(); f.layout = v; remap(o, G()); layoutStage(); } break;
    case "textPos": if (v !== f.textPos) { checkpoint(); const g = G(); f.textPos = v; f.layers.forEach((l) => { if (!l.full && l.y > g.h / 2) l.x = g.w - l.x; }); } break;
    case "photoStyle": checkpoint(); f.photoStyle = v; break;
    case "pattern": checkpoint(); f.bg.type = v; break;
    case "c1": case "c2": checkpoint(); f.bg[a] = v; break;
    case "pick-bg": pickFile("bg"); return;
    case "clear-bg": checkpoint(); f.bg.image = null; break;
    case "delete-frame":
      if (b.dataset.armed) { const id = f.id, del = st.onDelete; st = null; del(id); return; }
      b.dataset.armed = "1"; b.lastElementChild.textContent = "Tap again to delete";
      setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.lastElementChild.textContent = "Delete this frame"; } }, 4000);
      return;
    case "theme": st.theme = v; break;
    case "add-sticker": addSticker(v); return;
    case "add-text": addText(v); return;
    case "pick-layer": pickFile("layer"); return;
    case "pick-full": pickFile("full"); return;
    case "template": downloadTemplate(); return;
    case "select": st.sel = b.dataset.id; renderAll(); return;
    case "deselect": st.sel = null; renderAll(); return;
    case "fwd": if (target) move(target.id, +1); return;
    case "back": if (target) move(target.id, -1); return;
    case "dup": if (target) addLayer({ ...target, id: uid(), x: target.x + unit(), y: target.y + unit() }); return;
    case "del": if (target) { checkpoint(); f.layers = f.layers.filter((l) => l !== target); st.sel = null; } break;
    case "unbind": if (target) { checkpoint(); target.content = layerTextFor(target); delete target.bind; delete target.maxW; } break;
    case "font": if (target) { checkpoint(); target.font = v; if (!hasBold(v)) target.bold = false; } break;
    case "color": if (target) { checkpoint(); target[target.type === "text" ? "color" : "textColor"] = v; } break;
    case "to-bg": if (target) { checkpoint(); f.bg.image = target.blob; f.layers = f.layers.filter((l) => l !== target); st.sel = null; } break;
    default: return;
  }
  renderAll(); scheduleRender();
}
function layerTextFor(l) { return l.bind === "title" ? st.env.event.title : l.bind === "sub" ? st.env.event.sub : ""; }

function onPanelInput(e) {
  if (!st) return;
  const t = e.target;
  if (t.dataset.fprop === "name") { st.frame.name = t.value; return; }
  if (t.type === "color" && t.dataset.act) { // custom colour pickers
    if (!st.editing) { checkpoint(); st.editing = true; }
    const v = t.value.toUpperCase(), l = sel();
    if (t.dataset.act === "color" && l) l[l.type === "text" ? "color" : "textColor"] = v;
    else if (t.dataset.act === "c1" || t.dataset.act === "c2") st.frame.bg[t.dataset.act] = v;
    scheduleRender(); return;
  }
  const prop = t.dataset.prop, l = sel();
  if (!prop || !l) return;
  if (!st.editing) { checkpoint(); st.editing = true; }
  if (prop === "size") setSize(l, Number(t.value));
  else if (prop === "rot") l.rot = Number(t.value);
  else if (t.type === "checkbox") { l[prop] = t.checked; if (prop === "cut" && l.type === "sticker") l.cut = t.checked; }
  else l[prop] = t.value;
  updateSel(); scheduleRender();
  if (t.type === "checkbox") { st.editing = false; if (prop === "bold") renderInspector(); }
}
function onPanelChange(e) {
  if (!st) return;
  st.editing = false;
  if (e.target.type === "color") renderAll();
}

async function downloadTemplate() {
  const g = G(), blob = await template(st.frame.layout, st.frame.textPos);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `booth-${st.frame.layout}${st.frame.layout === "grid" ? `-message-${st.frame.textPos}` : ""}-template-${g.w}x${g.h}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  st.env.toast("Template saved to Downloads in the Files app.");
}

/* ---------------- wiring (once) ---------------- */
export function initStudio() {
  hydrateIcons($("studio"));
  const stage = $("stStage");
  stage.addEventListener("pointerdown", onStageDown);
  stage.addEventListener("pointermove", onStageMove);
  ["pointerup", "pointercancel"].forEach((ev) => stage.addEventListener(ev, onStageUp));
  const h = $("stHandle");
  h.addEventListener("pointerdown", onHandleDown);
  h.addEventListener("pointermove", onHandleMove);
  ["pointerup", "pointercancel"].forEach((ev) => h.addEventListener(ev, onHandleUp));
  $("stDel").addEventListener("click", (e) => { e.stopPropagation(); const l = sel(); if (!l) return; checkpoint(); st.frame.layers = st.frame.layers.filter((x) => x !== l); st.sel = null; renderAll(); scheduleRender(); });
  $("stTabs").addEventListener("click", (e) => { const t = e.target.closest('[role="tab"]'); if (!t || !st) return; st.tab = t.dataset.tab; renderPane(); });
  const panel = $("stPanel");
  panel.addEventListener("click", onPanelClick);
  panel.addEventListener("input", onPanelInput);
  panel.addEventListener("change", onPanelChange);
  $("stFile").addEventListener("change", onFile);
  $("stUndo").addEventListener("click", () => st && travel(st.undo, st.redo));
  $("stRedo").addEventListener("click", () => st && travel(st.redo, st.undo));
  $("stCancel").addEventListener("click", () => st && close(null));
  $("stSave").addEventListener("click", () => {
    if (!st) return;
    st.frame.name = (st.frame.name || "").trim() || "My frame";
    close(st.frame);
  });
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (st) { layoutStage(); scheduleRender(); } }, 120); });
}
