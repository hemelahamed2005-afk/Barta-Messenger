
const { app, BrowserWindow, shell } = require('electron');

const APP_URL = 'https://barta-messenger-production.up.railway.app/';

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    title: 'Barta Messenger',
    autoHideMenuBar: true,
    backgroundColor: '#001561',
    icon: 'barta-icon.ico',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.loadURL(APP_URL).catch((error) => {
    console.error('Barta loading error:', error);
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

