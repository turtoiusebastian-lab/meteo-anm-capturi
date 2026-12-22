// Aplicația de calculator Meteo ANM: o fereastră cu lista de capturi zilnice.
// Pozele, PDF-urile și ZIP-urile descărcate se salvează direct pe Desktop.
const { app, BrowserWindow, shell, Menu, Notification } = require('electron');
const path = require('path');
const fs = require('fs');

// METEO_ANM_ADRESA permite testarea aplicației cu o copie locală a paginii.
const ADRESA = process.env.METEO_ANM_ADRESA || 'https://turtoiusebastian-lab.github.io/meteo-anm-capturi/';
const GAZDA = new URL(ADRESA).host;

if (!app.requestSingleInstanceLock()) app.quit();

let fereastra;

// Dacă pe Desktop există deja un fișier cu același nume, adăugăm (2), (3)...
function caleLibera(folder, nume) {
  fs.mkdirSync(folder, { recursive: true });
  const ext = path.extname(nume);
  const baza = path.basename(nume, ext);
  let cale = path.join(folder, nume);
  for (let i = 2; fs.existsSync(cale); i++) cale = path.join(folder, `${baza} (${i})${ext}`);
  return cale;
}

// Arată un mesaj în pagina aplicației (funcția aratMesaj din app.js).
function mesaj(text, eroare = false) {
  if (!fereastra || fereastra.isDestroyed()) return;
  fereastra.webContents
    .executeJavaScript(`window.aratMesaj && window.aratMesaj(${JSON.stringify(text)}, ${eroare})`)
    .catch(() => {});
}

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

  // Descărcările (poze, PDF și ZIP) se salvează direct pe Desktop, fără întrebări,
  // iar în aplicație apare un mesaj cu numele fișierului.
  wc.session.on('will-download', (e, item) => {
    const tinta = caleLibera(app.getPath('desktop'), item.getFilename());
    item.setSavePath(tinta);
    item.once('done', (_ev, stare) => {
      const nume = path.basename(tinta);
      if (stare === 'completed') {
        mesaj(`Salvat pe Desktop: ${nume}`);
        if (Notification.isSupported()) {
          const n = new Notification({ title: 'Salvat pe Desktop', body: `${nume} – click ca să-l vezi.` });
          n.on('click', () => shell.showItemInFolder(tinta));
          n.show();
        }
      } else {
        mesaj(`Descărcarea nu a reușit (${nume}). Verifică internetul și încearcă din nou.`, true);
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
