// Aplicația de calculator Meteo ANM: o fereastră cu lista de capturi zilnice.
// Pozele descărcate se salvează în Descărcări\Meteo ANM.
const { app, BrowserWindow, shell, Menu, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

const ADRESA = 'https://turtoiusebastian-lab.github.io/meteo-anm-capturi/';
const GAZDA = 'turtoiusebastian-lab.github.io';

if (!app.requestSingleInstanceLock()) app.quit();

let fereastra;

function creeazaFereastra() {
  Menu.setApplicationMenu(null);
  fereastra = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 420,
    minHeight: 500,
    title: 'Meteo ANM',
    backgroundColor: '#eef3f8',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });

  const wc = fereastra.webContents;
  wc.setUserAgent(wc.getUserAgent() + ' MeteoANM-Desktop');

  // Linkurile externe se deschid în browser, nu în aplicație.
  wc.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => {
    try {
      const u = new URL(url);
      if (u.host !== GAZDA && u.protocol !== 'file:') { e.preventDefault(); shell.openExternal(url); }
    } catch (_) { /* ignorăm */ }
  });

  // Fără internet: arătăm un mesaj cu buton de reîncercare.
  wc.on('did-fail-load', (e, cod, descriere, url, principal) => {
    if (principal && cod !== -3) fereastra.loadFile(path.join(__dirname, 'fara-internet.html'));
  });

  // Descărcările merg direct în Descărcări\Meteo ANM, fără întrebări.
  wc.session.on('will-download', (e, item) => {
    const folder = path.join(app.getPath('downloads'), 'Meteo ANM');
    fs.mkdirSync(folder, { recursive: true });
    const tinta = path.join(folder, item.getFilename());
    item.setSavePath(tinta);
    item.once('done', (_ev, stare) => {
      if (stare === 'completed') {
        if (Notification.isSupported()) {
          const n = new Notification({ title: 'Descărcare gata', body: `${item.getFilename()} – în Descărcări\\Meteo ANM. Click ca să deschizi folderul.` });
          n.on('click', () => shell.showItemInFolder(tinta));
          n.show();
        }
      }
    });
  });

  // Tastă F5: reîncarcă lista de capturi.
  wc.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F5') { e.preventDefault(); fereastra.loadURL(ADRESA); }
  });

  fereastra.loadURL(ADRESA);
}

app.on('second-instance', () => {
  if (fereastra) { if (fereastra.isMinimized()) fereastra.restore(); fereastra.focus(); }
});
app.setAppUserModelId('ro.meteoanm.capturi');
app.whenReady().then(creeazaFereastra);
app.on('window-all-closed', () => app.quit());
