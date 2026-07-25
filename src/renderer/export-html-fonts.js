// Trimmed font loader for the standalone HTML export bundle — same
// FontFace-registration approach as src/renderer/fonts.js, but pointed at
// the export bundle's own export_assets/fonts/ folder instead of
// ../assets/fonts/. Kept as a separate file (not the app's fonts.js) since
// the base path differs and this only needs to load one already-known file
// per family, not the on-demand picker/registry behavior the app uses.

export async function loadExportFont(family, file) {
  if (!family || !file) return;
  try {
    const ff = new FontFace(family, `url("export_assets/fonts/${encodeURIComponent(file)}")`);
    await ff.load();
    document.fonts.add(ff);
  } catch {}
}
