// Electron main: prints the generated HTML files to PDF. usage: electron handbook-pdf.cjs <dir> <name>...
const { app, BrowserWindow } = require('electron');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const [dir, ...names] = process.argv.slice(2);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  for (const name of names) {
    await window.loadFile(join(dir, name + '.html'));
    writeFileSync(join(dir, name + '.pdf'), await window.webContents.printToPDF({ pageSize: 'A4', printBackground: true, generateTaggedPDF: true }));
  }
  app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
