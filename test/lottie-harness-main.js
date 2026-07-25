// Throwaway Electron entry point for Lottie export verification — NOT part
// of the shipped app (never referenced by package.json's main/build config).
// Reads a JSON's sibling fonts/images folders directly via fs (headless —
// can't reuse tools/lottie-preview/index.html's showDirectoryPicker() flow,
// since that API requires a real user gesture and won't run scripted),
// builds an inline page that registers those fonts/images and renders the
// animation via lottie-web, jumps to a requested frame, screenshots, quits.
//
// Usage: npx electron test/lottie-harness-main.js --json <path> --frame <n> --out <png>
// --json should point at a JSON file inside a real {name}-lottie/ export
// folder (fonts/ and images/ are read as its siblings, same layout the
// interactive viewer at tools/lottie-preview/ expects).
const { app, BrowserWindow, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const argv = process.argv.slice(1);
function argValue(flag) {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
}
const JSON_PATH = path.resolve(argValue('--json'));
const FRAME = Number(argValue('--frame') || 0);
const OUT = argValue('--out') || 'lottie-frame.png';
const EXPORT_DIR = path.dirname(JSON_PATH);

// Mirrors tools/lottie-preview/index.html's BUILTIN_FONTS + candidateFamilies
// (kept as a static copy — see that file for why).
const BUILTIN_FONTS = [
  ['Nulshock', 'Nulshock Bd.otf'],
  ['Iceland', 'Iceland-Regular.ttf'],
  ['Audiowide', 'Audiowide-Regular.ttf'],
  ['OperationNapalm', 'OperationNapalm-Regular.ttf'],
  ['EuroStyle', 'EuroStyle Normal.ttf'],
  ['Oxanium', 'Oxanium-Bold.ttf'],
  ['OxaniumSemi', 'Oxanium-SemiBold.ttf'],
  ['ShareTechMono', 'ShareTechMono-Regular.ttf'],
  ['UAVOSD', 'UAV-OSD-Mono.ttf'],
  ['SGA2', 'SGA2.ttf'],
];
function candidateFamilies(filename) {
  const families = ['UF_' + filename.replace(/[^a-zA-Z0-9]/g, '_')];
  const builtin = BUILTIN_FONTS.find(([, file]) => file === filename);
  if (builtin) families.push(builtin[0]);
  return families;
}

function listDir(dir) {
  try { return fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()); }
  catch { return []; }
}

const MIME_BY_EXT = { '.ttf': 'font/ttf', '.otf': 'font/otf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
function dataUrl(p) {
  const ext = path.extname(p).toLowerCase();
  const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
}

app.whenReady().then(async () => {
  const animationData = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));

  const imagesDir = path.join(EXPORT_DIR, 'images');
  if (Array.isArray(animationData.assets)) {
    for (const a of animationData.assets) {
      if (a.p && fs.existsSync(path.join(imagesDir, a.p))) {
        a.u = '';
        a.p = dataUrl(path.join(imagesDir, a.p));
        a.e = 1;
      }
    }
  }

  const fontFiles = listDir(path.join(EXPORT_DIR, 'fonts'));
  const fontFaceJs = fontFiles.map((name) => {
    const url = dataUrl(path.join(EXPORT_DIR, 'fonts', name));
    return candidateFamilies(name).map((fam) =>
      `loaders.push(new FontFace(${JSON.stringify(fam)}, 'url("${url}")').load().then(f => document.fonts.add(f)).catch(e => console.log('font load failed', ${JSON.stringify(fam)}, e.message)));`
    ).join('\n');
  }).join('\n');

  const lottieJs = fs.readFileSync(
    path.join(__dirname, '..', 'tools', 'lottie-preview', 'lottie.min.js'), 'utf8'
  );

  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#000;} #stage{width:1920px;height:1080px;}</style>
</head><body><div id="stage"></div>
<script>${lottieJs}</script>
<script>
const loaders = [];
${fontFaceJs}
window.loadReady = Promise.allSettled(loaders).then(() => new Promise((resolve, reject) => {
  const anim = lottie.loadAnimation({
    container: document.getElementById('stage'),
    renderer: 'svg', autoplay: false, loop: false,
    animationData: ${JSON.stringify(animationData)},
  });
  window.__anim = anim;
  anim.addEventListener('data_failed', () => reject(new Error('data_failed')));
  const t = setTimeout(() => reject(new Error('timeout waiting for DOMLoaded')), 8000);
  anim.addEventListener('DOMLoaded', () => { clearTimeout(t); resolve(); });
}));
window.jumpToFrame = (n) => { if (window.__anim) window.__anim.goToAndStop(n, true); };
window.addEventListener('error', (e) => console.log('page error:', e.message, e.error && e.error.stack));
</script>
</body></html>`;

  const win = new BrowserWindow({
    width: 1920, height: 1080, show: false, useContentSize: true,
    webPreferences: { contextIsolation: false, nodeIntegration: false, zoomFactor: 1 },
  });
  // capturePage() captures at CSS/logical pixels matching the window's
  // content size, NOT device pixels — so at OS scale factor 1.25 a window
  // sized 1920x1080 (logical) actually needs its *page* to think it's
  // 1920/1.25 x 1080/1.25 CSS px for the visible viewport to cover the full
  // design space. Simplest fix: force the page to render at zoomFactor
  // 1/scaleFactor so 1920 CSS px of content exactly fills the window.
  const sf = screen.getPrimaryDisplay().scaleFactor;
  win.webContents.on('console-message', (e, level, message) => console.log('[page]', message));

  const watchdog = setTimeout(() => { console.error('harness watchdog: forcing quit after 20s'); app.quit(); }, 20000);
  win.webContents.on('did-finish-load', async () => {
    if (sf !== 1) win.webContents.setZoomFactor(1 / sf);
    try {
      await win.webContents.executeJavaScript('window.loadReady');
    } catch (e) {
      console.error('loadReady failed:', e.message);
      clearTimeout(watchdog);
      app.quit();
      return;
    }
    await win.webContents.executeJavaScript(`window.jumpToFrame(${FRAME})`);
    // SVG text-layout settle needs longer than pure vector paths do — 1200ms
    // was the empirically-found reliable margin during development; shorter
    // waits intermittently captured mid-layout (letters missing/wrong glyph
    // metrics) even though DOMLoaded had already resolved.
    await new Promise((r) => setTimeout(r, Number(process.env.SETTLE_MS) || 1200));
    // set DUMP_SVG=1 to also dump the rendered <svg> innerHTML for direct
    // data inspection (path `d`, computed fill/opacity) — a more precise
    // signal than a screenshot when debugging keyframe correctness.
    if (process.env.DUMP_SVG) {
      const svg = await win.webContents.executeJavaScript('document.getElementById("stage").innerHTML');
      fs.writeFileSync('test/dump.svg.txt', svg);
    }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(OUT, img.toPNG());
    clearTimeout(watchdog);
    app.quit();
  });
  win.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'));
});
