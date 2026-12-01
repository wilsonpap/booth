// Lettering styles available to frames. All self-hosted (assets/fonts, SIL OFL).
export const FONTS = {
  modern: { label: "Modern", family: '"Bricolage Grotesque"', regular: 500, bold: 800, lh: 1.02, track: -0.02 },
  classic: { label: "Classic", family: '"Young Serif"', regular: 400, bold: 400, lh: 1.1, track: 0 },
  script: { label: "Script", family: '"Pinyon Script"', regular: 400, bold: 400, lh: 1.25, track: 0 },
  rounded: { label: "Rounded", family: "Fredoka", regular: 500, bold: 700, lh: 1.05, track: 0 },
  marker: { label: "Marker", family: "Caveat", regular: 500, bold: 700, lh: 1.05, track: 0 },
};
export const FONT_KEYS = Object.keys(FONTS);
export const hasBold = (key) => FONTS[key].bold !== FONTS[key].regular;

export function fontCss(key, bold, size) {
  const f = FONTS[key] || FONTS.modern;
  return `${bold ? f.bold : f.regular} ${size}px ${f.family}, system-ui, sans-serif`;
}

let loaded = null;
export function loadFonts() {
  if (!loaded) {
    loaded = Promise.all(FONT_KEYS.flatMap((k) => {
      const f = FONTS[k];
      return [...new Set([f.regular, f.bold])].map((w) => document.fonts.load(`${w} 40px ${f.family}`).catch(() => null));
    }));
  }
  return loaded;
}
