'use strict';
const fs = require('node:fs/promises');
function registerUsageIpc({ ipcMain, getWindow, entryURL, service, dialog, writeFile = fs.writeFile }) {
  function trusted(event) {
    const win = getWindow();
    return win && !win.isDestroyed() && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame && event.senderFrame?.url === entryURL;
  }
  const validRange=(start,end)=>Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>start&&end-start<=32*86400000&&end<=8640000000000000;
  const validSelection=s=>s&&validRange(s.start,s.end)&&Array.isArray(s.excludedApps)&&s.excludedApps.length<=100&&s.excludedApps.every(n=>typeof n==='string'&&n.length<=80)&&typeof s.filter==='string'&&(s.filter===''||s.filter==='idle'||/^app:.{1,80}$/u.test(s.filter));
  let exporting = false;
  const actions = {
    range: {valid:a=>a.length===2&&validRange(...a),run:(start,end)=>service.readRange(start,end)},
    snapshot: { valid: a => !a.length, run: () => service.getSnapshot() },
    pauseBriefly: { valid: args => !args.length, run: () => service.pauseBriefly() },
    enabled: { valid: a => a.length === 1 && typeof a[0] === 'boolean', run: value => service.setEnabled(value) },
    configure: { valid: a => a.length === 1 && a[0] && (a[0].retentionDays===undefined || Number.isInteger(a[0].retentionDays)&&a[0].retentionDays>=1&&a[0].retentionDays<=3650) && [3, 5, 10].includes(a[0].idleMinutes) && Array.isArray(a[0].excludedApps) && a[0].excludedApps.length <= 100 && a[0].excludedApps.every(v => typeof v === 'string' && v.length <= 80), run: prefs => service.configure(prefs) },
    clear: { valid: a => a.length === 1 && a[0] === 'clear-usage-history', run: () => service.clearHistory() },
    export: { valid: a => !a.length||a.length===1&&validSelection(a[0]), run: async selection => {
      if (exporting) return { cancelled: true };
      exporting = true;
      try {
        const filtered=selection?await service.exportSelection(selection):null;
        const result = await dialog.showSaveDialog(getWindow(), { title: '导出软件使用记录', defaultPath: selection?'软件使用记录-当前筛选.csv':'软件使用记录.csv', filters: [{ name: 'CSV 表格', extensions: ['csv'] }] });
        if (result.canceled || !result.filePath) return { cancelled: true };
        await writeFile(result.filePath, filtered??service.exportCsv(), 'utf8'); return { saved: true };
      } finally { exporting = false; }
    } }
  };
  for (const [name, action] of Object.entries(actions)) ipcMain.handle('island:usage-' + name, (event, ...args) => {
    if (!trusted(event) || !action.valid(args)) throw new Error('Usage request rejected');
    return action.run(...args);
  });
  const listener = snapshot => {
    const win = getWindow();
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed() && !win.webContents.isCrashed() && win.webContents.getURL() === entryURL) win.webContents.send('island:usage-update', snapshot);
  };
  service.on('update', listener);
  return () => { service.off('update', listener); for (const name of Object.keys(actions)) ipcMain.removeHandler('island:usage-' + name); };
}
module.exports = { registerUsageIpc };
