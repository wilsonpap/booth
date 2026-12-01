// Paper sets: each event picks one. Colours own whole bands, never accents.
// text/sub are checked for ≥4.5:1 against ground; cta fg/bg for ≥4.5:1.
export const PAPERS = {
  streamer: {
    name: "Streamer",
    ground: "#D3381F", text: "#FFFFFF", sub: "#FFFFFF",
    flags: ["#F6B320", "#1E8C8A", "#F7A1B5", "#FFFFFF"],
    cord: "#FFFFFF",
    cta: { bg: "#F6B320", fg: "#1F1A17" },
    alt: { bg: "#FFFFFF", fg: "#1F1A17" },
  },
  garden: {
    name: "Garden",
    ground: "#56715B", text: "#FFFFFF", sub: "#E6EFE4",
    flags: ["#F2C4C0", "#E2BE62", "#FFFFFF", "#2F4A37"],
    cord: "#F4EFE6",
    cta: { bg: "#F2C4C0", fg: "#1E2A22" },
    alt: { bg: "#FFFFFF", fg: "#1E2A22" },
  },
  midnight: {
    name: "Midnight",
    ground: "#1D2B53", text: "#FFFFFF", sub: "#D5DCF2",
    flags: ["#F6B320", "#F7A1B5", "#3FB8AF", "#FFFFFF"],
    cord: "#F6B320",
    cta: { bg: "#F6B320", fg: "#1D2B53" },
    alt: { bg: "#FFFFFF", fg: "#1D2B53" },
  },
  confetti: {
    name: "Confetti",
    ground: "#F6B320", text: "#1F1A17", sub: "#3D2A06",
    flags: ["#D3381F", "#1E8C8A", "#F7A1B5", "#FFFFFF"],
    cord: "#1F1A17",
    cta: { bg: "#1F1A17", fg: "#FFFFFF" },
    alt: { bg: "#FFFFFF", fg: "#1F1A17" },
  },
  blush: {
    name: "Blush",
    ground: "#F7A1B5", text: "#3A1420", sub: "#5A2233",
    flags: ["#7A2E4F", "#FFFFFF", "#D3381F", "#F6B320"],
    cord: "#7A2E4F",
    cta: { bg: "#7A2E4F", fg: "#FFFFFF" },
    alt: { bg: "#FFFFFF", fg: "#3A1420" },
  },
};
export const PAPER_IDS = Object.keys(PAPERS);

/* WCAG relative luminance / contrast, used to pick legible text on custom colours */
function lin(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
export function luminance(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export function readableOn(hex) {
  return contrast(hex, "#FFFFFF") >= contrast(hex, "#1F1A17") ? "#FFFFFF" : "#1F1A17";
}

/* apply a paper set to the guest-facing chrome */
export function applyPaper(id) {
  const p = PAPERS[id] || PAPERS.streamer;
  const r = document.documentElement.style;
  r.setProperty("--ground", p.ground);
  r.setProperty("--on-ground", p.text);
  r.setProperty("--on-ground-sub", p.sub);
  r.setProperty("--cta-bg", p.cta.bg);
  r.setProperty("--cta-fg", p.cta.fg);
  r.setProperty("--alt-bg", p.alt.bg);
  r.setProperty("--alt-fg", p.alt.fg);
  r.setProperty("--cord", p.cord);
  p.flags.forEach((f, i) => r.setProperty(`--flag${i + 1}`, f));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.ground);
  return p;
}
