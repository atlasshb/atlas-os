// Renders the real Atlas OS UI and saves a PNG — independent visual proof.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280, height: 820, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  try {
    await win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  } catch (e) { console.log('LOAD ERROR:', e.message); }
  await new Promise(r => setTimeout(r, 5000)); // let IPC populate (models/feeds)
  const img = await win.webContents.capturePage();
  const out = path.join(__dirname, 'atlas-os-proof.png');
  fs.writeFileSync(out, img.toPNG());
  console.log('CAPTURED ' + out + ' (' + fs.statSync(out).size + ' bytes)');
  app.quit();
});
app.on('window-all-closed', () => app.quit());
