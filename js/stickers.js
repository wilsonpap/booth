// Sticker library: flat paper shapes drawn as SVG, rasterised once with a white die-cut edge.
// Banners and bubbles carry an editable text box drawn later with the frame's own fonts.

const C = {
  tomato: "#D3381F", tomatoDk: "#A52A15", tomatoLt: "#E8563C", marigold: "#F6B320", marigoldDk: "#C98A0A",
  teal: "#1E8C8A", pink: "#F7A1B5", navy: "#1D2B53", sage: "#56715B", blush: "#F2C4C0",
  plum: "#7A2E4F", ink: "#1F1A17", white: "#FFFFFF", gold: "#E2BE62", goldDk: "#B8902F",
  lagoon: "#3FB8AF", sky: "#9FD3E6", icing: "#FFF7F2", plate: "#EDE6DD",
};

/* ---------- shape helpers (return SVG markup) ---------- */
function starPts(cx, cy, ro, ri, n = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}
const balloonPath = (cx, cy, r, fill, dk) => {
  const ry = r * 1.15, t = cy - ry, b = cy + ry;
  return `<path d="M${cx} ${t} C ${cx + r * 0.95} ${t} ${cx + r} ${cy - ry * 0.3} ${cx + r} ${cy} C ${cx + r} ${cy + ry * 0.62} ${cx + r * 0.42} ${b} ${cx} ${b} C ${cx - r * 0.42} ${b} ${cx - r} ${cy + ry * 0.62} ${cx - r} ${cy} C ${cx - r} ${cy - ry * 0.3} ${cx - r * 0.95} ${t} ${cx} ${t} Z" fill="${fill}"/>`
    + `<path d="M${cx - 8} ${b - 1} L${cx} ${b + 13} L${cx + 8} ${b - 1} Z" fill="${dk}"/>`
    + `<ellipse cx="${cx - r * 0.42}" cy="${cy - ry * 0.42}" rx="${r * 0.18}" ry="${r * 0.32}" fill="#FFFFFF" opacity=".5" transform="rotate(28 ${cx - r * 0.42} ${cy - ry * 0.42})"/>`;
};
const HEART = "M100 178 C 34 130 8 92 30 56 C 50 24 90 28 100 60 C 110 28 150 24 170 56 C 192 92 166 130 100 178 Z";
const heart = (fill, tf = "") => `<g transform="${tf}"><path d="${HEART}" fill="${fill}"/><ellipse cx="58" cy="66" rx="13" ry="22" fill="#FFFFFF" opacity=".45" transform="rotate(-35 58 66)"/></g>`;
const ribbon = (fill, dk) =>
  `<polygon points="0,38 48,38 48,106 0,106 18,72" fill="${dk}"/><polygon points="320,38 272,38 272,106 320,106 302,72" fill="${dk}"/>`
  + `<polygon points="32,92 48,106 48,92" fill="#000" opacity=".25"/><polygon points="288,92 272,106 272,92" fill="#000" opacity=".25"/>`
  + `<rect x="32" y="14" width="256" height="78" rx="6" fill="${fill}"/>`;
const ribbonText = { x: 44, y: 18, w: 232, h: 70 };
const bubble = (fill, stroke, flip = false) => {
  const d = "M40 10 H200 A30 30 0 0 1 230 40 V110 A30 30 0 0 1 200 140 H96 L54 176 L64 140 H40 A30 30 0 0 1 10 110 V40 A30 30 0 0 1 40 10 Z";
  return `<path d="${d}" fill="${fill}" ${stroke ? `stroke="${stroke}" stroke-width="7" stroke-linejoin="round"` : ""} ${flip ? 'transform="translate(240 0) scale(-1 1)"' : ""}/>`;
};
const bubbleText = { x: 22, y: 16, w: 196, h: 116 };
function confettiBurst() {
  const cols = [C.tomato, C.marigold, C.teal, C.pink, C.navy];
  let s = "";
  for (let i = 0; i < 22; i++) {
    const a = (i * 360) / 22, r = 46 + (i % 3) * 22;
    const x = 110 + r * Math.cos((a * Math.PI) / 180), y = 110 + r * Math.sin((a * Math.PI) / 180);
    s += `<rect x="${(x - 6).toFixed(1)}" y="${(y - 14).toFixed(1)}" width="12" height="28" rx="3" fill="${cols[i % 5]}" transform="rotate(${(a + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return s + `<circle cx="110" cy="110" r="16" fill="${C.marigold}"/>`;
}
function bunting() {
  const cols = [C.tomato, C.marigold, C.teal, C.pink, C.navy];
  let s = `<path d="M6 18 Q160 60 314 18" stroke="${C.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5, hw = 24 / 308;
    const pt = (u) => [6 + 308 * u, 18 + 84 * u * (1 - u)];
    const [ax, ay] = pt(t - hw), [bx, by] = pt(t + hw), [mx, my] = pt(t);
    s += `<polygon points="${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${mx.toFixed(1)},${(my + 70).toFixed(1)}" fill="${cols[i]}"/>`;
  }
  return s;
}
const flute = (tf) => `<g transform="${tf}">
  <path d="M0 0 L46 0 L38 82 Q23 100 8 82 Z" fill="#FFFFFF" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M5 26 L41 26 L35.5 80 Q23 94 10.5 80 Z" fill="${C.gold}"/>
  <circle cx="18" cy="48" r="3.5" fill="#FFFFFF"/><circle cx="28" cy="62" r="2.5" fill="#FFFFFF"/><circle cx="22" cy="36" r="2.5" fill="#FFFFFF"/>
  <rect x="20" y="92" width="6" height="48" fill="#FFFFFF" stroke="${C.ink}" stroke-width="4"/>
  <ellipse cx="23" cy="142" rx="26" ry="7" fill="#FFFFFF" stroke="${C.ink}" stroke-width="4"/></g>`;

/* ---------- the library ---------- */
export const THEMES = [
  { id: "all", label: "All" }, { id: "party", label: "Party" }, { id: "wedding", label: "Wedding" },
  { id: "props", label: "Props" }, { id: "accents", label: "Accents" },
];

export const STICKERS = [
  // party
  { key: "balloon", theme: "party", label: "Balloon", w: 200, h: 245, svg: balloonPath(100, 96, 72, C.tomato, C.tomatoDk) + `<path d="M100 192 C 86 206 116 220 98 240" stroke="${C.ink}" stroke-width="4" fill="none" stroke-linecap="round"/>` },
  { key: "balloons", theme: "party", label: "Balloons", w: 240, h: 265, svg:
    `<path d="M70 150 Q100 210 120 258 M170 150 Q140 210 120 258 M120 140 L120 258" stroke="${C.ink}" stroke-width="3.5" fill="none"/>`
    + balloonPath(70, 88, 50, C.teal, "#146462") + balloonPath(170, 88, 50, C.marigold, C.marigoldDk) + balloonPath(120, 70, 54, C.pink, "#E2738F") },
  { key: "cake", theme: "party", label: "Cake", w: 220, h: 215, svg:
    `<ellipse cx="110" cy="196" rx="100" ry="15" fill="${C.plate}"/>`
    + `<rect x="28" y="118" width="164" height="76" rx="10" fill="${C.pink}"/><rect x="28" y="118" width="164" height="22" rx="10" fill="${C.icing}"/>`
    + [44, 70, 96, 122, 148, 174].map((x) => `<circle cx="${x}" cy="140" r="9" fill="${C.icing}"/>`).join("")
    + `<rect x="58" y="72" width="104" height="50" rx="8" fill="${C.icing}"/><rect x="58" y="98" width="104" height="10" fill="${C.tomato}"/>`
    + [78, 104, 130].map((x) => `<rect x="${x}" y="38" width="12" height="36" rx="3" fill="${C.marigold}"/><path d="M${x + 6} 10 C ${x + 17} 24 ${x + 14} 34 ${x + 6} 34 C ${x - 2} 34 ${x - 5} 24 ${x + 6} 10 Z" fill="${C.tomato}"/>`).join("") },
  { key: "hat", theme: "party", label: "Party hat", w: 180, h: 220, svg:
    `<defs><clipPath id="hc"><path d="M90 20 L160 198 L20 198 Z"/></clipPath></defs><path d="M90 20 L160 198 L20 198 Z" fill="${C.teal}"/>`
    + `<g clip-path="url(#hc)">${[0, 1, 2, 3, 4].map((i) => `<rect x="-40" y="${50 + i * 36}" width="260" height="14" fill="${C.marigold}" transform="rotate(-18 90 ${50 + i * 36})"/>`).join("")}</g>`
    + `<rect x="12" y="190" width="156" height="20" rx="10" fill="${C.pink}"/><circle cx="90" cy="20" r="18" fill="${C.pink}"/>` },
  { key: "gift", theme: "party", label: "Present", w: 200, h: 200, svg:
    `<ellipse cx="70" cy="48" rx="32" ry="18" fill="${C.marigold}" transform="rotate(-28 70 48)"/><ellipse cx="130" cy="48" rx="32" ry="18" fill="${C.marigold}" transform="rotate(28 130 48)"/>`
    + `<rect x="30" y="86" width="140" height="102" rx="6" fill="${C.tomato}"/><rect x="20" y="62" width="160" height="32" rx="6" fill="${C.tomatoLt}"/>`
    + `<rect x="89" y="62" width="22" height="126" fill="${C.marigold}"/><circle cx="100" cy="60" r="13" fill="${C.marigoldDk}"/>` },
  { key: "confetti", theme: "party", label: "Confetti", w: 220, h: 220, svg: confettiBurst() },
  { key: "yay", theme: "party", label: "Yay! banner", w: 320, h: 120, svg: ribbon(C.tomato, C.tomatoDk), text: { ...ribbonText, font: "modern", bold: true, color: "#FFFFFF", value: "Yay!" } },
  { key: "hbd", theme: "party", label: "Birthday banner", w: 320, h: 120, svg: ribbon(C.marigold, C.marigoldDk), text: { ...ribbonText, font: "modern", bold: true, color: C.ink, value: "Happy birthday" } },
  // wedding
  { key: "heart", theme: "wedding", label: "Heart", w: 200, h: 190, svg: heart(C.tomato) },
  { key: "hearts", theme: "wedding", label: "Two hearts", w: 230, h: 200, svg: heart(C.pink, "translate(0 20) scale(.8)") + heart(C.tomato, "translate(70 10) scale(.8)") },
  { key: "rings", theme: "wedding", label: "Rings", w: 220, h: 200, svg:
    `<circle cx="84" cy="124" r="52" fill="none" stroke="${C.gold}" stroke-width="16"/><circle cx="138" cy="124" r="52" fill="none" stroke="${C.goldDk}" stroke-width="16"/>`
    + `<path d="M84 172 A52 52 0 0 0 125 155" fill="none" stroke="${C.gold}" stroke-width="16"/>`
    + `<polygon points="84,34 108,58 84,80 60,58" fill="${C.sky}" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/><path d="M60 58 H108 M84 34 L74 58 L84 80 L94 58 Z" stroke="#FFFFFF" stroke-width="2.5" fill="none"/>` },
  { key: "glasses", theme: "wedding", label: "Champagne", w: 220, h: 215, svg:
    flute("translate(48 36) rotate(-14)") + flute("translate(124 26) rotate(14)")
    + `<polygon points="${starPts(110, 18, 16, 6, 4, -90)}" fill="${C.marigold}"/>` },
  { key: "flower", theme: "wedding", label: "Flower", w: 200, h: 200, svg:
    [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="100" cy="52" rx="30" ry="46" fill="${C.pink}" transform="rotate(${a} 100 100)"/>`).join("")
    + [30, 90, 150, 210, 270, 330].map((a) => `<ellipse cx="100" cy="64" rx="14" ry="26" fill="${C.blush}" transform="rotate(${a} 100 100)"/>`).join("")
    + `<circle cx="100" cy="100" r="26" fill="${C.marigold}"/>` },
  { key: "married", theme: "wedding", label: "Just married", w: 320, h: 120, svg: ribbon(C.navy, "#111A36"), text: { ...ribbonText, font: "script", bold: false, color: "#FFFFFF", value: "Just married" } },
  { key: "mrmrs", theme: "wedding", label: "Mr & Mrs", w: 320, h: 120, svg: ribbon(C.blush, "#D9A29C"), text: { ...ribbonText, font: "script", bold: false, color: C.ink, value: "Mr & Mrs" } },
  { key: "cheers", theme: "wedding", label: "Cheers bubble", w: 240, h: 180, svg: bubble(C.marigold, null, true), text: { ...bubbleText, font: "marker", bold: true, color: C.ink, value: "Cheers!" } },
  // props
  { key: "specs", theme: "props", label: "Glasses", w: 260, h: 110, svg:
    `<rect x="16" y="22" width="98" height="70" rx="30" fill="${C.lagoon}" fill-opacity=".35" stroke="${C.ink}" stroke-width="12"/><rect x="146" y="22" width="98" height="70" rx="30" fill="${C.lagoon}" fill-opacity=".35" stroke="${C.ink}" stroke-width="12"/>`
    + `<path d="M114 48 Q130 30 146 48" stroke="${C.ink}" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M16 40 L4 30 M244 40 L256 30" stroke="${C.ink}" stroke-width="10" stroke-linecap="round"/>` },
  { key: "tache", theme: "props", label: "Moustache", w: 240, h: 100, svg:
    `<path d="M120 40 C 104 18 70 14 52 34 C 40 48 22 56 6 46 C 14 74 46 90 80 78 C 100 70 112 60 120 56 C 128 60 140 70 160 78 C 194 90 226 74 234 46 C 218 56 200 48 188 34 C 170 14 136 18 120 40 Z" fill="${C.ink}"/>` },
  { key: "crown", theme: "props", label: "Crown", w: 220, h: 170, svg:
    `<path d="M20 152 L10 42 L62 90 L110 16 L158 90 L210 42 L200 152 Z" fill="${C.gold}" stroke-linejoin="round"/><rect x="20" y="128" width="180" height="24" rx="4" fill="${C.goldDk}"/>`
    + `<circle cx="10" cy="40" r="11" fill="${C.gold}"/><circle cx="110" cy="14" r="11" fill="${C.gold}"/><circle cx="210" cy="40" r="11" fill="${C.gold}"/>`
    + `<circle cx="60" cy="140" r="8" fill="${C.teal}"/><circle cx="110" cy="140" r="9" fill="${C.tomato}"/><circle cx="160" cy="140" r="8" fill="${C.teal}"/>` },
  { key: "bowtie", theme: "props", label: "Bow tie", w: 220, h: 120, svg:
    `<path d="M110 60 L18 14 Q4 60 18 106 Z" fill="${C.tomato}"/><path d="M110 60 L202 14 Q216 60 202 106 Z" fill="${C.tomato}"/>`
    + [[44, 40], [60, 76], [36, 70], [176, 40], [160, 76], [184, 70], [74, 54], [146, 54]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#FFFFFF"/>`).join("")
    + `<rect x="92" y="40" width="36" height="40" rx="9" fill="${C.tomatoDk}"/>` },
  { key: "lips", theme: "props", label: "Lips", w: 220, h: 120, svg:
    `<path d="M10 58 C 50 64 170 64 210 58 C 180 104 140 112 110 112 C 80 112 40 104 10 58 Z" fill="${C.tomatoLt}"/>`
    + `<path d="M10 58 C 40 22 70 14 92 30 C 102 38 110 38 110 38 C 110 38 118 38 128 30 C 150 14 180 22 210 58 C 170 64 50 64 10 58 Z" fill="${C.tomato}"/>`
    + `<ellipse cx="140" cy="88" rx="20" ry="7" fill="#FFFFFF" opacity=".4"/>` },
  { key: "tophat", theme: "props", label: "Top hat", w: 200, h: 200, svg:
    `<rect x="48" y="28" width="104" height="142" rx="6" fill="${C.ink}"/><ellipse cx="100" cy="28" rx="52" ry="11" fill="#3A322D"/>`
    + `<rect x="48" y="124" width="104" height="24" fill="${C.tomato}"/><ellipse cx="100" cy="172" rx="94" ry="19" fill="${C.ink}"/>` },
  { key: "hi", theme: "props", label: "Speech bubble", w: 240, h: 180, svg: bubble("#FFFFFF", C.ink), text: { ...bubbleText, font: "modern", bold: true, color: C.ink, value: "Hi!" } },
  { key: "omg", theme: "props", label: "Pink bubble", w: 240, h: 180, svg: bubble(C.pink, null, true), text: { ...bubbleText, font: "rounded", bold: true, color: C.ink, value: "OMG!" } },
  // accents
  { key: "sparkle", theme: "accents", label: "Sparkle", w: 200, h: 200, svg: `<path d="M100 6 C 108 70 130 92 194 100 C 130 108 108 130 100 194 C 92 130 70 108 6 100 C 70 92 92 70 100 6 Z" fill="${C.marigold}"/>` },
  { key: "star", theme: "accents", label: "Star", w: 200, h: 200, svg: `<polygon points="${starPts(100, 106, 94, 42)}" fill="${C.teal}" stroke="${C.teal}" stroke-width="10" stroke-linejoin="round"/>` },
  { key: "dots", theme: "accents", label: "Dots", w: 200, h: 200, svg:
    [[58, 58, 28, C.tomato], [134, 46, 18, C.marigold], [150, 124, 32, C.teal], [74, 144, 22, C.pink], [108, 94, 12, C.navy]].map(([x, y, r, f]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`).join("") },
  { key: "squiggle", theme: "accents", label: "Squiggle", w: 240, h: 100, svg: `<path d="M16 60 C 40 8 62 10 80 50 S 120 92 140 50 S 180 8 200 50 S 222 78 226 62" stroke="${C.pink}" stroke-width="18" fill="none" stroke-linecap="round"/>` },
  { key: "arrow", theme: "accents", label: "Arrow", w: 220, h: 160, svg: `<path d="M22 132 C 62 42 140 30 184 70" stroke="${C.ink}" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M152 44 L194 76 L146 98" stroke="${C.ink}" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` },
  { key: "rosette", theme: "accents", label: "Rosette", w: 200, h: 240, svg:
    `<polygon points="70,150 102,160 86,236 72,220 56,232" fill="${C.teal}"/><polygon points="130,150 98,160 114,236 128,220 144,232" fill="${C.marigold}"/>`
    + `<polygon points="${starPts(100, 92, 84, 72, 18)}" fill="${C.tomato}"/><circle cx="100" cy="92" r="60" fill="#FFFFFF"/><circle cx="100" cy="92" r="50" fill="none" stroke="${C.tomato}" stroke-width="4"/>`,
    text: { x: 58, y: 58, w: 84, h: 68, font: "modern", bold: true, color: C.ink, value: "Best!" } },
  { key: "ribbon", theme: "accents", label: "Ribbon banner", w: 320, h: 120, svg: ribbon(C.teal, "#146462"), text: { ...ribbonText, font: "modern", bold: true, color: "#FFFFFF", value: "Your text" } },
  { key: "bunting", theme: "accents", label: "Bunting", w: 320, h: 120, svg: bunting() },
];
export const STICKER = Object.fromEntries(STICKERS.map((s) => [s.key, s]));

/* ---------- rasterising ---------- */
const RASTER_W = 720; // px across the sticker's own width
const cache = new Map();

function svgDoc(def, scale) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${def.w} ${def.h}" width="${def.w * scale}" height="${def.h * scale}">${def.svg}</svg>`;
}

/* returns { plain, cut, pad, scale }: plain/cut canvases cover the sticker box plus pad on every side */
export function stickerRaster(key) {
  if (cache.has(key)) return cache.get(key);
  const def = STICKER[key];
  const p = (async () => {
    const scale = RASTER_W / def.w;
    const W = Math.round(def.w * scale), H = Math.round(def.h * scale);
    const pad = Math.round(RASTER_W * 0.045);
    const url = URL.createObjectURL(new Blob([svgDoc(def, scale)], { type: "image/svg+xml" }));
    const img = new Image();
    img.src = url;
    try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    const mk = () => { const c = document.createElement("canvas"); c.width = W + pad * 2; c.height = H + pad * 2; return c; };
    const plain = mk(); plain.getContext("2d").drawImage(img, pad, pad, W, H);
    // die-cut edge: dilate a white silhouette around the art
    const sil = mk(), s = sil.getContext("2d");
    s.drawImage(img, pad, pad, W, H);
    s.globalCompositeOperation = "source-in"; s.fillStyle = "#FFFFFF"; s.fillRect(0, 0, sil.width, sil.height);
    const cut = mk(), k = cut.getContext("2d"), r = pad * 0.62;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; k.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
    k.drawImage(sil, 0, 0);
    k.drawImage(plain, 0, 0);
    return { plain, cut, pad, scale, W, H };
  })();
  cache.set(key, p);
  return p;
}

/* small preview for the picker */
const thumbs = new Map();
export async function stickerThumb(key, size = 120) {
  if (thumbs.has(key)) return thumbs.get(key);
  const r = await stickerRaster(key);
  const c = document.createElement("canvas");
  const s = Math.min(size / r.cut.width, size / r.cut.height);
  c.width = size; c.height = size;
  c.getContext("2d").drawImage(r.cut, (size - r.cut.width * s) / 2, (size - r.cut.height * s) / 2, r.cut.width * s, r.cut.height * s);
  const url = c.toDataURL("image/png");
  thumbs.set(key, url);
  return url;
}
