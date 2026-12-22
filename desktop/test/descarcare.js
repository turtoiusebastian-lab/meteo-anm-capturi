// Test automat pentru aplicația de calculator: pornește aplicația cu o copie locală
// a paginii, apasă "Descarcă" (o poză, un PDF, apoi ZIP-ul) și verifică fișierele de pe Desktop.
// Rulare: node test/descarcare.js
const { _electron: electron } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { adaugaPdfuri } = require('../../scripts/pdf');
const https = require('https');

const SITE = 'https://turtoiusebastian-lab.github.io/meteo-anm-capturi/';
const APP = path.join(__dirname, '..', '..', 'app');

function descarcaText(url) {
  return new Promise((res, rej) => https.get(url, (r) => {
    if (r.statusCode !== 200) return rej(new Error(url + ' HTTP ' + r.statusCode));
    const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => res(Buffer.concat(b)));
  }).on('error', rej));
}

// Server local: fișierele aplicației din app/, pozele reale de pe site și PDF-urile făcute din ele.
async function pornesteServer() {
  const index = JSON.parse((await descarcaText(SITE + 'capturi/index.json')).toString());
  if (!index.zile.length) throw new Error('Nu există capturi pe site pentru test');
  index.zile = index.zile.slice(0, 1);
  const ziua = index.zile[0].zi;
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'meteo-'));
  const folder = path.join(site, 'capturi', ziua);
  fs.mkdirSync(folder, { recursive: true });
  for (const f of [...index.zile[0].statii.map((s) => s.fisier), `ANM_${ziua}.zip`]) {
    fs.writeFileSync(path.join(folder, f), await descarcaText(`${SITE}capturi/${ziua}/${f}`));
  }
  const caleIndex = path.join(site, 'capturi', 'index.json');
  fs.writeFileSync(caleIndex, JSON.stringify(index));
  const { erori } = adaugaPdfuri(site);
  if (erori.length) throw new Error('PDF-uri nefăcute: ' + erori.join('; '));
  const zi = JSON.parse(fs.readFileSync(caleIndex, 'utf8')).zile[0];
  const tipuri = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.pdf': 'application/pdf',
    '.zip': 'application/zip', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let corp;
    try { corp = fs.readFileSync(path.join(p.startsWith('/capturi/') ? site : APP, p)); } catch (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': tipuri[path.extname(p)] || 'application/octet-stream' });
    res.end(corp);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, site, zi, adresa: `http://127.0.0.1:${server.address().port}/` };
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
  const { server, site, zi, adresa } = await pornesteServer();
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
    const pdfuri = zi.statii.map((s) => path.join(desktop, s.numePdf));
    const curata = () => { for (const f of [poza, zip, ...pdfuri]) fs.rmSync(f, { force: true }); };
    curata();

    const fereastra = await aplicatie.firstWindow();
    await fereastra.waitForSelector('.captura a[download]', { timeout: 60000 });

    await fereastra.click('.captura a[download]');
    const png = await asteaptaFisier(poza);
    if (png.subarray(1, 4).toString() !== 'PNG') throw new Error('Fișierul descărcat nu e PNG');
    console.log(`OK poză pe Desktop: ${path.basename(poza)} (${png.length} octeți)`);

    // PDF-ul fiecărei stații, cu numele "Situatie Meteo <stația> <ieri> - <azi>.pdf".
    for (const [i, s] of zi.statii.entries()) {
      await fereastra.locator('.captura a.btn-pdf').nth(i).click();
      const pdf = await asteaptaFisier(pdfuri[i]);
      if (!pdf.equals(fs.readFileSync(path.join(site, 'capturi', zi.zi, s.pdf)))) throw new Error('PDF diferit de cel publicat: ' + s.numePdf);
      if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Fișierul descărcat nu e PDF');
      console.log(`OK PDF pe Desktop: ${s.numePdf} (${pdf.length} octeți)`);
    }

    await fereastra.click('.zi-antet a[download]');
    const z = await asteaptaFisier(zip);
    if (z.subarray(0, 2).toString() !== 'PK') throw new Error('Fișierul descărcat nu e ZIP');
    console.log(`OK ZIP pe Desktop: ${path.basename(zip)} (${z.length} octeți)`);

    // Descărcarea din fereastra mare (click pe poză → Descarcă).
    fs.rmSync(poza, { force: true });
    await fereastra.click('.miniatura');
    await fereastra.click('#viz-descarca');
    await asteaptaFisier(poza);
    fs.rmSync(pdfuri[0], { force: true });
    await fereastra.click('#viz-descarca-pdf');
    await asteaptaFisier(pdfuri[0]);
    console.log('OK descărcare din fereastra mare (poză și PDF)');

    await asteapta(1000);
    const mesaj = await fereastra.evaluate(() => document.getElementById('mesaj')?.textContent || '');
    if (!mesaj.includes('Salvat pe Desktop')) throw new Error('Nu a apărut mesajul de confirmare: ' + mesaj);
    console.log('OK mesaj:', mesaj);
    await fereastra.screenshot({ path: path.join(__dirname, 'rezultat-desktop.png') });
    curata();
    ok = true;
  } finally {
    await aplicatie.close();
    server.close();
    fs.rmSync(site, { recursive: true, force: true });
  }
  if (!ok) process.exit(1);
  console.log('TOATE TESTELE DE DESCĂRCARE AU TRECUT');
})().catch((e) => { console.error('TEST EȘUAT:', e); process.exit(1); });
