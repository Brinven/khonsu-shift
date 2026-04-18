const { ipcMain } = require('electron');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (err) {
  console.warn('[updater] electron-updater not available:', err.message);
}

function setupUpdater(mainWindow) {
  if (!autoUpdater) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update:available', info && info.version);
    }
  });

  autoUpdater.on('update-downloaded', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update:ready');
    }
  });

  autoUpdater.on('error', (err) => {
    console.warn('[updater] error:', err.message);
  });

  ipcMain.handle('updater:check', async () => {
    try {
      const res = await autoUpdater.checkForUpdates();
      if (res && res.updateInfo && res.updateInfo.version) {
        const current = require('electron').app.getVersion();
        if (res.updateInfo.version !== current) {
          await autoUpdater.downloadUpdate();
          return { ok: true, version: res.updateInfo.version, downloading: true };
        }
        return { ok: true, upToDate: true, version: current };
      }
      return { ok: true, upToDate: true };
    } catch (err) {
      return { error: err.message };
    }
  });

  ipcMain.handle('updater:install', () => {
    try {
      autoUpdater.quitAndInstall();
      return { ok: true };
    } catch (err) {
      return { error: err.message };
    }
  });
}

module.exports = { setupUpdater };
