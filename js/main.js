import { PAPERS, PAPER_IDS, applyPaper } from "./papers.js";
import { hydrateIcons, iconSvg } from "./icons.js";
import { kv, frames as framesDb, shots as shotsDb, nextNumber } from "./db.js";
import { startCamera, stopCamera, cameraLive, grabFrame, describeCameraError, videoEl } from "./camera.js";
import { geometry, compose, toBlob, printSheet, template, fontsReady } from "./compose.js";
import { openStudio, initStudio } from "./studio.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DEFAULTS = {
  title: "Photo booth", sub: "", paper: "streamer", layout: "strip",
  frameStrip: "paper", frameGrid: "paper",
  countdown: 3, reset: 40, facing: "user", mirror: true, reel: true, passHash: null, gridText: "right",
};
let S = { ...DEFAULTS };
let frameList = [];
let screen = "boot";
let busy = false;

/* ---------------- helpers ---------------- */
function setScreen(name) {
  screen = name;
  document.body.dataset.screen = name;
  if (name !== "attract") stopReel();
  if (name === "attract") scheduleReel();
}
let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}
async function saveSettings() { await kv.set("settings", S); }
function frameFor(layout) {
  const id = layout === "grid" ? S.frameGrid : S.frameStrip;
  return frameList.find((f) => f.id === id && f.layout === layout) || { id: "paper", kind: "paper" };
}
const pad3 = (n) => String(n).padStart(3, "0");
function setRadio(group, value) {
  group.querySelectorAll('[role="radio"]').forEach((b) => b.setAttribute("aria-checked", String(b.dataset.value === String(value))));
}
function bindRadio(group, onPick) {
  group.addEventListener("click", (e) => {
    const b = e.target.closest('[role="radio"]');
    if (!b || !group.contains(b)) return;
    setRadio(group, b.dataset.value);
    onPick(b.dataset.value);
  });
}
/* two-tap confirm for destructive buttons */
function confirmTap(btn, label, action) {
  if (btn.dataset.armed) { delete btn.dataset.armed; btn.lastElementChild.textContent = btn.dataset.label; action(); return; }
  btn.dataset.label = btn.dataset.label || btn.lastElementChild.textContent;
  btn.dataset.armed = "1"; btn.lastElementChild.textContent = label;
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.lastElementChild.textContent = btn.dataset.label; } }, 4000);
}

/* keep the screen awake while the booth runs */
let wakeLock = null;
async function keepAwake() {
  try { if (!wakeLock && "wakeLock" in navigator) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => (wakeLock = null)); } } catch { /* not allowed yet */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    keepAwake();
    if (["attract", "choose", "capture"].includes(screen)) ensureCamera();
  }
});

/* share sheet: send, AirDrop, Print, Save Video etc. Must be called straight from a tap. */
async function shareBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type || "image/jpeg" });
  if (!navigator.share || (navigator.canShare && !navigator.canShare({ files: [file] }))) {
    toast("Sharing isn't available in this browser. Press and hold the photo to save it.");
    return;
  }
  try { await navigator.share({ files: [file] }); }
  catch (e) { if (e.name !== "AbortError") toast("Couldn't open the share sheet. Try again."); }
}

/* ---------------- camera ---------------- */
async function ensureCamera() {
  try {
    await startCamera(S.facing);
    videoEl().classList.toggle("mirrored", S.facing === "user");
    return true;
  } catch (e) {
    const d = describeCameraError(e);
    $("camProblemTitle").textContent = d.title;
    $("camProblemBody").textContent = d.body;
    setScreen("camProblem");
    return false;
  }
}
$("camRetry").addEventListener("click", async () => { if (await ensureCamera()) showAttract(); });

/* ---------------- the pennant string ---------------- */
let flagCount = 3;
function drawBunting(count) {
  flagCount = count;
  const svg = $("buntingSvg");
  const W = Math.max(320, window.innerWidth), H = $("bunting").clientHeight || 140;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const top = 14, sag = Math.min(34, H * 0.25);
  const at = (t) => [t * W, top + 4 * sag * t * (1 - t)];
  let d = "";
  for (let i = 0; i <= 48; i++) { const [x, y] = at(i / 48); d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }
  const fw = Math.min((W / count) * 0.46, 150), fh = Math.min(fw * 1.12, H - top - sag - 8);
  let html = `<path class="cord" d="${d}"/>`;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const [ax, ay] = at(t - fw / 2 / W), [bx, by] = at(t + fw / 2 / W), [mx, my] = at(t);
    const pts = `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${mx.toFixed(1)},${(my + fh).toFixed(1)}`;
    html += `<polygon class="slot" points="${pts}"/><polygon class="flag" data-i="${i}" points="${pts}" style="fill:var(--flag${(i % 4) + 1})"/>`;
  }
  svg.innerHTML = html;
}
function raiseFlag(i) { $("buntingSvg").querySelector(`.flag[data-i="${i}"]`)?.classList.add("on"); }
let resizeT;
window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => drawBunting(flagCount), 120); });

/* ---------------- attract ---------------- */
function attractFlagCount() { return 3; } // both layouts take three photos
function renderAttract() {
  $("eventTitle").textContent = S.title || "Photo booth";
  $("eventSub").textContent = S.sub || "";
  $("eventSub").hidden = !S.sub;
}
async function showAttract() {
  busy = false;
  clearResultTimer();
  renderAttract();
  setScreen("attract");
  drawBunting(attractFlagCount());
  if (!cameraLive()) ensureCamera();
}

/* recent photos alternate with the live mirror */
let reelTimer = null, reelUrls = [];
function stopReel() {
  clearTimeout(reelTimer); reelTimer = null;
  const r = $("reel"); r.classList.remove("show");
}
function scheduleReel() {
  clearTimeout(reelTimer);
  if (!S.reel) return;
  reelTimer = setTimeout(playReel, 12000);
}
async function playReel() {
  if (screen !== "attract") return;
  const recent = await shotsDb.latest(S.layout === "grid" ? 2 : 3).catch(() => []);
  if (!recent.length || screen !== "attract") { scheduleReel(); return; }
  reelUrls.forEach(URL.revokeObjectURL);
  reelUrls = recent.map((s) => URL.createObjectURL(s.blob));
  const r = $("reel");
  r.innerHTML = reelUrls.map((u, i) => `<img src="${u}" alt="" style="--tilt:${[-2.5, 1.5, -1][i]}deg">`).join("");
  requestAnimationFrame(() => requestAnimationFrame(() => r.classList.add("show")));
  reelTimer = setTimeout(() => { r.classList.remove("show"); scheduleReel(); }, 5500);
}

/* ---------------- a guest session ---------------- */
async function begin() {
  if (busy) return;
  keepAwake();
  if (!(await ensureCamera())) return;
  if (S.layout === "guest") { openChoose(); return; }
  run(S.layout);
}
$("attract").addEventListener("click", begin); // anywhere on the start screen, band included

let chooseTimer;
function renderChooseArt() {
  const cells = ["<i></i>", "<i></i>", "<i></i>"];
  cells.splice(S.gridText === "left" ? 2 : 3, 0, '<i class="msg">Aa</i>');
  $("chooseGridArt").innerHTML = cells.join("");
}
function openChoose() {
  renderChooseArt();
  setScreen("choose");
  drawBunting(3);
  clearTimeout(chooseTimer);
  chooseTimer = setTimeout(() => screen === "choose" && showAttract(), 20000);
}
document.querySelectorAll(".choice").forEach((b) => b.addEventListener("click", () => { clearTimeout(chooseTimer); run(b.dataset.layout); }));
$("chooseBack").addEventListener("click", () => { clearTimeout(chooseTimer); showAttract(); });

async function countdown(n) {
  const cell = $("countCell"), digit = $("countDigit");
  cell.classList.remove("hide");
  for (let i = n; i > 0; i--) {
    digit.textContent = i;
    digit.classList.remove("tick"); void digit.offsetWidth; digit.classList.add("tick");
    await sleep(1000);
  }
  cell.classList.add("hide");
}
function flash() {
  const f = $("flash");
  f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
}

let current = null; // { no, layout, blob, printBlob, url }
async function run(layout) {
  if (busy) return;
  busy = true;
  const L = geometry(layout, S.gridText);
  setScreen("capture");
  drawBunting(L.shots);
  const photos = [];
  try {
    for (let i = 0; i < L.shots; i++) {
      $("shotLabel").textContent = ""; // the pennant string is the progress indicator
      await countdown(i === 0 ? S.countdown : Math.min(S.countdown, 3));
      if (!cameraLive()) throw Object.assign(new Error("camera stopped"), { name: "AbortError" });
      photos.push(grabFrame(S.mirror && S.facing === "user"));
      flash();
      raiseFlag(i);
      await sleep(i === L.shots - 1 ? 650 : 900);
    }
    $("shotLabel").textContent = "Making your photo…";
    const no = await nextNumber();
    const canvas = await compose({ layout, photos, frame: frameFor(layout), paperId: S.paper, event: { title: S.title, sub: S.sub }, no, textPos: S.gridText });
    const blob = await toBlob(canvas);
    await shotsDb.put({ no, layout, created: Date.now(), blob });
    const pblob = await printSheet(blob, layout);
    showResult({ no, layout, blob, printBlob: pblob });
  } catch (e) {
    busy = false;
    if (e?.name === "QuotaExceededError") toast("The iPad is out of space for photos. Ask the host to clear the gallery.");
    else if (!cameraLive()) { if (await ensureCamera()) showAttract(); return; }
    else toast("Something went wrong making your photo. Please try again.");
    showAttract();
  }
}

/* ---------------- result ---------------- */
let resultTimer = null, resultLeft = 0;
function clearResultTimer() { clearInterval(resultTimer); resultTimer = null; }
function resetCountdown() {
  resultLeft = S.reset;
  $("resetNote").textContent = `Back to the start in ${resultLeft} s`;
}
function showResult(r) {
  if (current?.url) URL.revokeObjectURL(current.url);
  current = { ...r, url: URL.createObjectURL(r.blob) };
  $("resultImg").src = current.url;
  $("resultImg").alt = `Your photo, number ${pad3(r.no)}`;
  setScreen("result");
  busy = false;
  startResultTimer();
}
function startResultTimer() {
  resetCountdown();
  clearResultTimer();
  resultTimer = setInterval(() => {
    resultLeft -= 1;
    if (resultLeft <= 0) { showAttract(); return; }
    $("resetNote").textContent = `Back to the start in ${resultLeft} s`;
  }, 1000);
}
/* the booth must not reset underneath a guest who is choosing a printer */
async function shareFromResult(blob, name) {
  clearResultTimer();
  $("resetNote").textContent = "";
  await shareBlob(blob, name);
  if (screen === "result") startResultTimer();
}
$("result").addEventListener("pointerdown", resetCountdown);
$("printBtn").addEventListener("click", () => current && shareFromResult(current.printBlob, `booth-${pad3(current.no)}-print.jpg`));
$("sendBtn").addEventListener("click", () => current && shareFromResult(current.blob, `booth-${pad3(current.no)}.jpg`));
$("doneBtn").addEventListener("click", showAttract);

/* ---------------- host corner + passcode ---------------- */
let holdTimer = null;
$("hostCorner").addEventListener("pointerdown", () => { holdTimer = setTimeout(openHost, 1800); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => $("hostCorner").addEventListener(ev, () => clearTimeout(holdTimer)));

async function hashCode(code) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`booth:${code}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
let lockMode = "unlock", lockEntry = "", lockFirst = "", lockReturn = "attract", lockIdle;
function openHost() {
  if (S.passHash) openLock("unlock", "attract");
  else openAdmin();
}
function openLock(mode, returnTo) {
  lockMode = mode; lockReturn = returnTo; lockEntry = ""; lockFirst = "";
  $("lockTitle").textContent = mode === "unlock" ? "Host passcode" : "New passcode";
  $("lockMsg").textContent = mode === "unlock" ? "" : "Choose 4 digits only you know.";
  paintDots();
  setScreen("lock");
  bumpLockIdle();
}
function bumpLockIdle() { clearTimeout(lockIdle); lockIdle = setTimeout(() => screen === "lock" && leaveLock(), 30000); }
function leaveLock() { clearTimeout(lockIdle); lockReturn === "admin" ? openAdmin() : showAttract(); }
function paintDots() { $("lockDots").querySelectorAll("i").forEach((d, i) => d.classList.toggle("on", i < lockEntry.length)); }
function buildKeypad() {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "erase"];
  $("keypad").innerHTML = keys.map((k) =>
    k === "" ? '<button class="blank" tabindex="-1" aria-hidden="true"></button>'
      : k === "erase" ? `<button class="erase" data-k="erase" aria-label="Delete digit">${iconSvg("erase")}</button>`
        : `<button data-k="${k}">${k}</button>`).join("");
  $("keypad").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    bumpLockIdle();
    if (b.dataset.k === "erase") lockEntry = lockEntry.slice(0, -1);
    else if (lockEntry.length < 4) lockEntry += b.dataset.k;
    paintDots();
    if (lockEntry.length === 4) setTimeout(submitCode, 120);
  });
}
function shakeDots(msg) {
  const d = $("lockDots");
  d.classList.remove("shake"); void d.offsetWidth; d.classList.add("shake");
  $("lockMsg").textContent = msg;
  lockEntry = ""; paintDots();
}
async function submitCode() {
  if (lockMode === "unlock") {
    if ((await hashCode(lockEntry)) === S.passHash) { clearTimeout(lockIdle); openAdmin(); }
    else shakeDots("Wrong passcode. Try again.");
  } else if (!lockFirst) {
    lockFirst = lockEntry; lockEntry = ""; paintDots();
    $("lockMsg").textContent = "Enter it again to confirm.";
  } else if (lockEntry === lockFirst) {
    S.passHash = await hashCode(lockEntry); await saveSettings();
    clearTimeout(lockIdle); openAdmin(); toast("Passcode saved.");
  } else {
    lockFirst = ""; shakeDots("Those didn't match. Choose 4 digits again.");
  }
}
$("lockCancel").addEventListener("click", leaveLock);

/* ---------------- host settings ---------------- */
function swatchChip(paper) {
  const flags = paper.flags.slice(0, 3).map((f, i) => `<polygon points="${8 + i * 22},4 ${26 + i * 22},4 ${17 + i * 22},26" fill="${f}"/>`).join("");
  return `<span class="swatch-chip" style="background:${paper.ground}"><svg viewBox="0 0 76 30" aria-hidden="true"><path d="M0 3 Q38 9 76 3" stroke="${paper.cord}" stroke-width="2" fill="none"/>${flags}</svg></span>`;
}
function renderPaperPick() {
  $("paperPick").innerHTML = PAPER_IDS.map((id) =>
    `<button type="button" class="swatch" role="radio" data-value="${id}" aria-checked="${S.paper === id}">${swatchChip(PAPERS[id])}<span>${PAPERS[id].name}</span></button>`).join("");
}
async function thumbFor(layout, frame) {
  const c = await compose({ layout, photos: null, frame, paperId: S.paper, event: { title: S.title, sub: S.sub }, no: 27, textPos: S.gridText });
  const t = document.createElement("canvas");
  const h = 300, w = Math.round((c.width / c.height) * h);
  t.width = w; t.height = h;
  t.getContext("2d").drawImage(c, 0, 0, w, h);
  return t.toDataURL("image/jpeg", 0.85);
}
async function renderFrames() {
  frameList = await framesDb.all().catch(() => []);
  for (const layout of ["strip", "grid"]) {
    const box = $(layout === "strip" ? "framesStrip" : "framesGrid");
    const selected = layout === "strip" ? S.frameStrip : S.frameGrid;
    const items = [{ id: "paper", kind: "paper", name: "Event paper", layout }, ...frameList.filter((f) => f.layout === layout)];
    const thumbs = await Promise.all(items.map((f) => thumbFor(layout, f).catch(() => "")));
    box.innerHTML = items.map((f, i) => `
      <div class="frame-item">
        <button type="button" class="frame-pick" role="radio" aria-checked="${f.id === selected}" data-layout="${layout}" data-id="${f.id}">
          <img src="${thumbs[i]}" alt=""><span>${escapeHtml(f.name)}</span>
        </button>
        ${f.id === "paper" ? "" : `<button type="button" class="link" data-action="edit-frame" data-id="${f.id}">Edit</button>`}
      </div>`).join("");
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

async function renderStats() {
  const n = await shotsDb.count().catch(() => 0);
  let used = "";
  try { const e = await navigator.storage?.estimate?.(); if (e?.usage) used = ` · ${Math.max(1, Math.round(e.usage / 1e6))} MB used on this iPad`; } catch { /* ignore */ }
  $("photoStats").textContent = n ? `${n} photo${n === 1 ? "" : "s"} taken${used}.` : "No photos yet.";
}

async function openAdmin() {
  clearResultTimer();
  $("fTitle").value = S.title; $("fSub").value = S.sub;
  renderPaperPick();
  setRadio($("layoutSeg"), S.layout);
  setRadio($("gridTextSeg"), S.gridText);
  setRadio($("countSeg"), S.countdown);
  setRadio($("resetSeg"), S.reset);
  setRadio($("camSeg"), S.facing);
  $("fMirror").checked = S.mirror; $("fReel").checked = S.reel;
  $("passBanner").hidden = !!S.passHash;
  $("passBtnLabel").textContent = S.passHash ? "Change passcode" : "Set passcode";
  setScreen("admin");
  renderStats();
  await renderFrames();
}
let titleT;
function onEventText() {
  S.title = $("fTitle").value.trim() || "Photo booth";
  S.sub = $("fSub").value.trim();
  saveSettings();
  clearTimeout(titleT); titleT = setTimeout(renderFrames, 400);
}
$("fTitle").addEventListener("input", onEventText);
$("fSub").addEventListener("input", onEventText);
bindRadio($("paperPick"), (v) => { S.paper = v; applyPaper(v); saveSettings(); renderFrames(); });
bindRadio($("layoutSeg"), (v) => { S.layout = v; saveSettings(); });
bindRadio($("gridTextSeg"), (v) => { S.gridText = v; saveSettings(); renderFrames(); });
bindRadio($("countSeg"), (v) => { S.countdown = Number(v); saveSettings(); });
bindRadio($("resetSeg"), (v) => { S.reset = Number(v); saveSettings(); });
bindRadio($("camSeg"), (v) => { S.facing = v; saveSettings(); stopCamera(); });
$("fMirror").addEventListener("change", (e) => { S.mirror = e.target.checked; saveSettings(); });
$("fReel").addEventListener("change", (e) => { S.reel = e.target.checked; saveSettings(); });
$("adminDone").addEventListener("click", showAttract);

["framesStrip", "framesGrid"].forEach((id) => $(id).addEventListener("click", (e) => {
  const b = e.target.closest(".frame-pick"); if (!b) return;
  if (b.dataset.layout === "grid") S.frameGrid = b.dataset.id; else S.frameStrip = b.dataset.id;
  saveSettings();
  setRadio($(id), "__none");
  $(id).querySelectorAll(".frame-pick").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
}));

$("admin").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-action]"); if (!b) return;
  const a = b.dataset.action;
  if (a === "set-pass") openLock("set", "admin");
  else if (a === "gallery") openGallery();
  else if (a === "new-frame") openFrameStudio(null, "design");
  else if (a === "upload-frame") openFrameStudio(null, "upload");
  else if (a === "edit-frame") { const f = frameList.find((x) => x.id === b.dataset.id); if (f) openFrameStudio(f, "design"); }
  else if (a === "template") downloadTemplate(b.dataset.layout);
  else if (a === "clear-gallery") {
    const n = await shotsDb.count();
    if (!n) { toast("There are no photos to delete."); return; }
    confirmTap(b, `Tap again to delete ${n} photo${n === 1 ? "" : "s"}`, async () => {
      await shotsDb.clear(); renderStats(); toast("All photos deleted.");
    });
  }
});

async function downloadTemplate(layout) {
  const blob = await template(layout, S.gridText);
  const G = geometry(layout, S.gridText);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `booth-${layout}${layout === "grid" ? `-message-${S.gridText}` : ""}-template-${G.w}x${G.h}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Template saved to Downloads in the Files app.");
}

/* ---------------- gallery ---------------- */
let galleryUrls = [], galleryShots = [];
async function openGallery() {
  setScreen("gallery");
  galleryUrls.forEach(URL.revokeObjectURL);
  galleryShots = (await shotsDb.all().catch(() => [])).sort((a, b) => b.no - a.no);
  galleryUrls = galleryShots.map((s) => URL.createObjectURL(s.blob));
  $("galleryCount").textContent = galleryShots.length ? `· ${galleryShots.length}` : "";
  $("galleryEmpty").hidden = galleryShots.length > 0;
  $("galleryShareAll").disabled = !galleryShots.length;
  $("galleryGrid").innerHTML = galleryShots.map((s, i) =>
    `<button type="button" class="g-item" data-i="${i}" aria-label="Photo number ${pad3(s.no)}"><span class="g-img"><img src="${galleryUrls[i]}" alt="" loading="lazy"></span><span>No. ${pad3(s.no)}</span></button>`).join("");
}
$("galleryBack").addEventListener("click", openAdmin);
$("galleryGrid").addEventListener("click", (e) => {
  const b = e.target.closest(".g-item"); if (b) openViewer(Number(b.dataset.i));
});
$("galleryShareAll").addEventListener("click", async () => {
  const files = galleryShots.map((s) => new File([s.blob], `booth-${pad3(s.no)}.jpg`, { type: "image/jpeg" }));
  if (!navigator.share || (navigator.canShare && !navigator.canShare({ files }))) { toast("Too many to send at once. Open a photo to send it on its own."); return; }
  try { await navigator.share({ files }); } catch (e) { if (e.name !== "AbortError") toast("Couldn't send all photos. Try sending them one at a time."); }
});

let viewing = null;
async function openViewer(i) {
  const s = galleryShots[i]; if (!s) return;
  viewing = { ...s, url: galleryUrls[i], printBlob: null };
  $("viewerImg").src = viewing.url;
  $("viewerImg").alt = `Photo number ${pad3(s.no)}`;
  $("viewerNo").textContent = `No. ${pad3(s.no)}`;
  setScreen("viewer");
  viewing.printBlob = await printSheet(s.blob, s.layout); // ready before Print is tapped
}
$("viewerClose").addEventListener("click", openGallery);
$("viewerSend").addEventListener("click", () => viewing && shareBlob(viewing.blob, `booth-${pad3(viewing.no)}.jpg`));
$("viewerPrint").addEventListener("click", () => viewing?.printBlob && shareBlob(viewing.printBlob, `booth-${pad3(viewing.no)}-print.jpg`));
$("viewerDelete").addEventListener("click", (e) => {
  confirmTap(e.currentTarget, "Tap again to delete", async () => {
    await shotsDb.remove(viewing.no); toast(`No. ${pad3(viewing.no)} deleted.`); openGallery();
  });
});

/* ---------------- frame studio ---------------- */
function studioEnv() {
  return {
    event: { title: S.title, sub: S.sub }, paperId: S.paper, gridText: S.gridText,
    layout: S.layout === "grid" ? "grid" : "strip", setScreen, toast,
  };
}
function openFrameStudio(frame, mode) {
  openStudio(frame, {
    env: studioEnv(), mode,
    onDone: async (saved) => {
      if (!saved) { openAdmin(); return; }
      try {
        await framesDb.put(saved);
        if (saved.layout === "grid") { S.frameGrid = saved.id; if (S.frameStrip === saved.id) S.frameStrip = "paper"; }
        else { S.frameStrip = saved.id; if (S.frameGrid === saved.id) S.frameGrid = "paper"; }
        await saveSettings();
        toast(`"${saved.name}" saved and in use.`);
      } catch { toast("Couldn't save the frame. The iPad may be out of space."); }
      openAdmin();
    },
    onDelete: async (id) => {
      await framesDb.remove(id);
      if (S.frameStrip === id) S.frameStrip = "paper";
      if (S.frameGrid === id) S.frameGrid = "paper";
      await saveSettings(); toast("Frame deleted."); openAdmin();
    },
  });
}

/* ---------------- boot ---------------- */
async function boot() {
  hydrateIcons();
  buildKeypad();
  initStudio();
  let first = false;
  try {
    const saved = await kv.get("settings");
    first = !saved;
    S = { ...DEFAULTS, ...(saved || {}) };
  } catch { /* storage unavailable: run with defaults */ }
  applyPaper(S.paper);
  fontsReady();
  navigator.storage?.persist?.().catch(() => {});
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  frameList = await framesDb.all().catch(() => []);
  if (first) { await saveSettings(); openAdmin(); toast("Welcome! Name your event, then tap Back to booth."); }
  else showAttract();
}
boot();
