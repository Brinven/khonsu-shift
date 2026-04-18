'use strict';

const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

async function generatePdf({ filePath, year, month, statuses, profile, pattern, templateName }) {
  const win = new BrowserWindow({
    show: false,
    width: 1100,
    height: 850,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  try {
    const payload = {
      year, month,
      statuses,
      platoon: profile && profile.platoon,
      templateName,
      shiftStart: pattern.shiftStart || '06:30',
    };
    const encoded = encodeURIComponent(Buffer.from(JSON.stringify(payload)).toString('base64'));
    const url = `file://${path.join(__dirname, '..', '..', 'renderer', 'print', 'calendarPrint.html').replace(/\\/g, '/')}?d=${encoded}`;

    await win.loadURL(url);
    await new Promise((r) => setTimeout(r, 150));

    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'Letter',
      landscape: true,
      margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });

    fs.writeFileSync(filePath, pdfBuffer);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

module.exports = { generatePdf };
