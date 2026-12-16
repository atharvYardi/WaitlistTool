/**
 * Electron shell: loads the production Angular build from disk.
 */
const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  win.once('ready-to-show', () => win.show());
  const indexHtml = path.join(__dirname, 'dist', 'waitlist-app', 'browser', 'index.html');
  win.loadFile(indexHtml);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
