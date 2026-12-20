// Test automat pentru aplicația de calculator: pornește aplicația cu o copie locală
// a paginii, apasă "Descarcă" (o poză, apoi ZIP-ul) și verifică fișierele de pe Desktop.
// Rulare: node test/descarcare.js
const { _electron: electron } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');

const SITE = 'https://turtoiusebastian-lab.github.io/meteo-anm-capturi/';
const APP = path.join(__dirname, '..', '..', 'app');

function descarcaText(url) {
  return new Promise((res, rej) => https.get(url, (r) => {
    if (r.statusCode !== 200) return rej(new Error(url + ' HTTP ' + r.statusCode));
    const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => res(Buffer.concat(b)));
  }).on('error', rej));
}

// Server local: fișierele aplicației din app/ și pozele reale de pe site.
async function pornesteServer() {
  const index = JSON.parse((await descarcaText(SITE + 'capturi/index.json')).toString());
  if (!index.zile.length) throw new Error('Nu există capturi pe site pentru test');
  const cache = new Map([['/capturi/index.json', Buffer.from(JSON.stringify(index))]]);
  const zi = index.zile[0];
  for (const f of [...zi.statii.map((s) => s.fisier), `ANM_${zi.zi}.zip`]) {
    cache.set(`/capturi/${zi.zi}/${f}`, await descarcaText(`${SITE}capturi/${zi.zi}/${f}`));
  }
  const tipuri = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.zip': 'application/zip', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let corp = cache.get(p);
    if (!corp) { try { corp = fs.readFileSync(path.join(APP, p)); } catch (e) { res.writeHead(404); return res.end(); } }
    res.writeHead(200, { 'Content-Type': tipuri[path.extname(p)] || 'application/octet-stream' });
    res.end(corp);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, zi, adresa: `http://127.0.0.1:${server.address().port}/` };
}

const asteapta = (ms) => new Promise((r) => setTimeout(r, ms));

async function asteaptaFisier(cale, secunde = 30) {
  for (let i = 0; i < secunde * 2; i++) {
    if (fs.existsSync(cale) && fs.statSync(cale).size > 0) { await asteapta(500); return fs.readFileSync(cale); }
    await asteapta(500);
  }
  throw new Error('Fișierul nu a apărut: ' + cale);
}

(async () => {
  const { server, zi, adresa } = await pornesteServer();
  const extra = process.env.ELECTRON_TEST_ARGS ? process.env.ELECTRON_TEST_ARGS.split(' ') : [];
  const aplicatie = await electron.launch({
    executablePath: require('electron'),
    args: [...extra, path.join(__dirname, '..')],
    env: { ...process.env, METEO_ANM_ADRESA: adresa },
  });
  let ok = false;
  try {
    const desktop = await aplicatie.evaluate(({ app }) => app.getPath('desktop'));
    console.log('Desktop:', desktop);
    const poza = path.join(desktop, `ANM_${zi.zi}_${zi.statii[0].fisier}`);
    const zip = path.join(desktop, `ANM_${zi.zi}.zip`);
    for (const f of [poza, zip]) fs.rmSync(f, { force: true });

    const fereastra = await aplicatie.firstWindow();
    await fereastra.waitForSelector('.captura a[download]', { timeout: 60000 });

    await fereastra.click('.captura a[download]');
    const png = await asteaptaFisier(poza);
    if (png.subarray(1, 4).toString() !== 'PNG') throw new Error('Fișierul descărcat nu e PNG');
    console.log(`OK poză pe Desktop: ${path.basename(poza)} (${png.length} octeți)`);

    await fereastra.click('.zi-antet a[download]');
    const z = await asteaptaFisier(zip);
    if (z.subarray(0, 2).toString() !== 'PK') throw new Error('Fișierul descărcat nu e ZIP');
    console.log(`OK ZIP pe Desktop: ${path.basename(zip)} (${z.length} octeți)`);

    // Descărcarea din fereastra mare (click pe poză → Descarcă).
    fs.rmSync(poza, { force: true });
    await fereastra.click('.miniatura');
    await fereastra.click('#viz-descarca');
    await asteaptaFisier(poza);
    console.log('OK descărcare din fereastra mare');

    await asteapta(1000);
    const mesaj = await fereastra.evaluate(() => document.getElementById('mesaj')?.textContent || '');
    if (!mesaj.includes('Salvat pe Desktop')) throw new Error('Nu a apărut mesajul de confirmare: ' + mesaj);
    console.log('OK mesaj:', mesaj);
    await fereastra.screenshot({ path: path.join(__dirname, 'rezultat-desktop.png') });
    for (const f of [poza, zip]) fs.rmSync(f, { force: true });
    ok = true;
  } finally {
    await aplicatie.close();
    server.close();
  }
  if (!ok) process.exit(1);
  console.log('TOATE TESTELE DE DESCĂRCARE AU TRECUT');
})().catch((e) => { console.error('TEST EȘUAT:', e); process.exit(1); });
