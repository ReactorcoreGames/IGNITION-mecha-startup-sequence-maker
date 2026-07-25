// Font registry: lazily registers font files from assets/fonts as FontFaces
// with sanitized family ids, and keeps pretty display names for the UI.

import { FONT_FILES } from './config.js';

const fontRegistry = new Map(); // family -> {file, pretty}
const fileToFamily = new Map();

export function prettyFontName(file) {
  return file.replace(/\.(ttf|otf)$/i, '');
}

export async function registerFontFile(file) {
  if (fileToFamily.has(file)) return fileToFamily.get(file);
  const fam = 'UF_' + file.replace(/[^a-zA-Z0-9]/g, '_');
  try {
    const ff = new FontFace(fam, `url("../assets/fonts/${encodeURIComponent(file)}")`);
    await ff.load();
    document.fonts.add(ff);
    fontRegistry.set(fam, { file, pretty: prettyFontName(file) });
    fileToFamily.set(file, fam);
    return fam;
  } catch {
    return null;
  }
}

export async function loadBuiltinFonts() {
  await Promise.allSettled(
    FONT_FILES.map(async ([fam, file]) => {
      const ff = new FontFace(fam, `url("../assets/fonts/${encodeURIComponent(file)}")`);
      await ff.load();
      document.fonts.add(ff);
      fontRegistry.set(fam, { file, pretty: fam });
      fileToFamily.set(file, fam);
    })
  );
}

export function fontPretty(family) {
  return fontRegistry.get(family)?.pretty || family;
}

// Backing filename for a registered family (builtin or user-picked), or null.
export function fontFile(family) {
  return fontRegistry.get(family)?.file || null;
}
