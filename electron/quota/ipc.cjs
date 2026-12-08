'use strict';
function registerQuotaIpc({ ipcMain, getWindow, entryURL, service }) {
  function trusted(event) {
    const win = getWindow();
    return win && !win.isDestroyed() && event.sender === win.webContents &&
      event.senderFrame === win.webContents.mainFrame && event.senderFrame?.url === entryURL;
  }
  const methods = { 'island:quota-state': () => service.getState(),
    'island:quota-refresh': () => service.refresh(), 'island:quota-disconnect': () => service.disconnect() };
  for (const [channel, action] of Object.entries(methods)) ipcMain.handle(channel, (event, ...args) => {
    if (!trusted(event) || args.length !== 0) throw new Error('Quota request rejected');
    return action();
  });
  const listener = snapshot => {
    const win = getWindow();
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed() && !win.webContents.isCrashed() && win.webContents.getURL() === entryURL) {
      win.webContents.send('island:quota-update', snapshot);
    }
  };
  service.on('update', listener);
  return () => { service.off('update', listener); for (const channel of Object.keys(methods)) ipcMain.removeHandler(channel); };
}
module.exports = { registerQuotaIpc };
