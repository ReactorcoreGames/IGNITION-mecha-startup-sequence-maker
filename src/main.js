const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

let ffmpegPath;
try {
  ffmpegPath = require('ffmpeg-static');
  if (ffmpegPath && ffmpegPath.includes('app.asar')) {
    ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked');
  }
} catch (e) {
  ffmpegPath = 'ffmpeg'; // fall back to system ffmpeg in dev
}

const ASSETS_DIR = path.join(__dirname, '..', 'assets');

// --- CLI flags for automated testing ---------------------------------------
const argv = process.argv.slice(1);
function argValue(flag) {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
}
const AUTO_EXPORT = argValue('--autoexport'); // output .mp4 path
const AUTO_EXPORT_HTML = argValue('--autoexporthtml'); // dest folder for HTML export
const AUTO_EXPORT_STILLS = argValue('--autoexportstills'); // dest folder for PNG stills
const AUTO_EXPORT_ALPHA = argValue('--autoexportalpha'); // output .webm path
const AUTO_EXPORT_LOTTIE = argValue('--autoexportlottie'); // dest folder for Lottie/JSON export
const AUTO_CONFIG = argValue('--config');     // optional config .json path
const SCREENSHOT = argValue('--screenshot');  // capture editor UI then quit
const OVERLAY = argValue('--overlay');        // open a picker/section before capture
const SURPRISE = argv.includes('--surprise'); // roll Surprise Me before --config/--autoexport

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#07090d',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(ASSETS_DIR, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => {
    win.show();
    if (SCREENSHOT) {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(SCREENSHOT, img.toPNG());
        } catch (e) { console.error(e); }
        app.quit();
      }, 4500);
    }
  });
}

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark'; // keeps Chromium popups (color picker) on-theme
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// --- generic helpers --------------------------------------------------------

ipcMain.handle('get-boot-info', () => ({
  autoExport: AUTO_EXPORT,
  autoExportHtml: AUTO_EXPORT_HTML,
  autoExportStills: AUTO_EXPORT_STILLS,
  autoExportAlpha: AUTO_EXPORT_ALPHA,
  autoExportLottie: AUTO_EXPORT_LOTTIE,
  autoConfig: AUTO_CONFIG ? fs.readFileSync(AUTO_CONFIG, 'utf8') : null,
  overlay: OVERLAY,
  surprise: SURPRISE,
}));

ipcMain.handle('list-assets', (e, sub) => {
  const dir = path.join(ASSETS_DIR, sub);
  try {
    return fs.readdirSync(dir).filter((f) => !f.startsWith('!'));
  } catch {
    return [];
  }
});

ipcMain.handle('pick-save-path', async (e, defaultName) => {
  const isWebm = path.extname(defaultName).toLowerCase() === '.webm';
  const res = await dialog.showSaveDialog(win, {
    title: 'Save your video',
    defaultPath: path.join(app.getPath('videos'), defaultName),
    filters: [isWebm ? { name: 'WebM video (alpha)', extensions: ['webm'] } : { name: 'MP4 video', extensions: ['mp4'] }],
  });
  return res.canceled ? null : res.filePath;
});

ipcMain.handle('open-folder', (e, p) => {
  shell.showItemInFolder(p);
});

ipcMain.handle('pick-export-folder', async (e, kind) => {
  const res = await dialog.showOpenDialog(win, {
    title: kind === 'lottie' ? 'Choose a folder for your Lottie/JSON export' : 'Choose a folder for your HTML export',
    defaultPath: app.getPath('videos'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return res.canceled ? null : res.filePaths[0];
});

// Renderer sends: {destDir, textFiles:[{relPath,content}], copyFiles:[{src,relPath}]}
// `src` is {kind:'assets'|'renderer', name} — resolved here against ASSETS_DIR
// or the src/renderer/ dir, so the renderer never hands main.js a raw
// filesystem path. All output is written under destDir/export_html/.
// Renderer builds all the HTML-export logic (which assets are used,
// bootstrap JS, config JSON); this handler is a dumb file writer since the
// renderer has no fs access.
const RENDERER_DIR = path.join(__dirname, 'renderer');
ipcMain.handle('export-html-write', (e, { destDir, rootName, textFiles, copyFiles }) => {
  const root = path.join(destDir, rootName || 'export_html');
  for (const { relPath, content } of textFiles || []) {
    const p = path.join(root, relPath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content, 'utf8');
  }
  for (const { src, relPath } of copyFiles || []) {
    const baseDir = src.kind === 'renderer' ? RENDERER_DIR : ASSETS_DIR;
    const from = path.join(baseDir, src.name);
    const p = path.join(root, relPath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.copyFileSync(from, p);
  }
  return root;
});

ipcMain.handle('pick-stills-folder', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Choose a folder for your stills',
    defaultPath: app.getPath('pictures'),
    properties: ['openDirectory', 'createDirectory'],
  });
  return res.canceled ? null : res.filePaths[0];
});

// Renderer sends: {destDir, files:[{name, data}]} where data is a PNG
// Uint8Array — written flat into destDir (no bundle/subfolder, unlike the
// HTML export: stills are just images, nothing to keep siblings with).
ipcMain.handle('export-stills-write', (e, { destDir, files }) => {
  fs.mkdirSync(destDir, { recursive: true });
  for (const { name, data } of files || []) {
    fs.writeFileSync(path.join(destDir, name), Buffer.from(data));
  }
  return destDir;
});

// Renderer sends: {destDir, textFiles:[{relPath,content}],
// copyFiles:[{src,relPath}], binaryFiles:[{relPath,data}]} where binaryFiles'
// data is a WAV Uint8Array — the one export format needing all three payload
// shapes at once (JSON text, copied font/emblem files, and an in-memory-
// synthesized binary). All output written under destDir/export_lottie/.
ipcMain.handle('export-lottie-write', (e, { destDir, rootName, textFiles, copyFiles, binaryFiles }) => {
  const root = path.join(destDir, rootName || 'export_lottie');
  for (const { relPath, content } of textFiles || []) {
    const p = path.join(root, relPath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content, 'utf8');
  }
  for (const { src, relPath } of copyFiles || []) {
    const baseDir = src.kind === 'renderer' ? RENDERER_DIR : ASSETS_DIR;
    const from = path.join(baseDir, src.name);
    const p = path.join(root, relPath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.copyFileSync(from, p);
  }
  for (const { relPath, data } of binaryFiles || []) {
    const p = path.join(root, relPath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.from(data));
  }
  return root;
});

ipcMain.handle('quit-app', () => app.quit());

ipcMain.handle('open-external', (e, url) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url);
});

// --- export pipeline --------------------------------------------------------
// Renderer sends: export-begin {outPath,fps,width,height, wav:Buffer}
// then a stream of export-frame (PNG buffers), then export-finish.

let ff = null;
let ffDone = null;
let tempWav = null;

ipcMain.handle('export-begin', async (e, opts) => {
  const { outPath, fps, wav, alpha } = opts;
  tempWav = null;
  if (wav) {
    tempWav = path.join(os.tmpdir(), `ignition-audio-${Date.now()}.wav`);
    fs.writeFileSync(tempWav, Buffer.from(wav));
  }
  const args = ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  if (tempWav) args.push('-i', tempWav);
  if (alpha) {
    args.push('-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p');
    if (tempWav) args.push('-c:a', 'libopus', '-b:a', '128k', '-shortest');
  } else {
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p');
    if (tempWav) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  }
  args.push(outPath);

  ff = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  ff.stderr.on('data', (d) => { stderr += d.toString(); if (stderr.length > 40000) stderr = stderr.slice(-20000); });
  ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg exited ' + code + '\n' + stderr.slice(-2000)))));
  });
  return true;
});

ipcMain.handle('export-frame', (e, png) => {
  return new Promise((resolve, reject) => {
    if (!ff) return reject(new Error('export not started'));
    const ok = ff.stdin.write(Buffer.from(png));
    if (ok) resolve();
    else ff.stdin.once('drain', resolve);
  });
});

ipcMain.handle('export-finish', async () => {
  if (!ff) return;
  ff.stdin.end();
  try {
    await ffDone;
  } finally {
    if (tempWav) { try { fs.unlinkSync(tempWav); } catch {} }
    ff = null;
  }
  return true;
});

ipcMain.handle('export-abort', () => {
  if (ff) {
    try { ff.kill('SIGKILL'); } catch {}
    ff = null;
  }
  if (tempWav) { try { fs.unlinkSync(tempWav); } catch {} }
  return true;
});
