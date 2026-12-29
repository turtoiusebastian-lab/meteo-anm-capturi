// Test automat pentru aplicația de calculator: pornește aplicația cu o copie locală
// a paginii, apasă "Descarcă" (o poză, un PDF, apoi ZIP-ul) și verifică fișierele de pe Desktop.
// Rulare: node test/descarcare.js
const { _electron: electron } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pdfDinPng } = require('../../scripts/pdf');
const https = require('https');

const SITE = 'https://turtoiusebastian-lab.github.io/meteo-anm-capturi/';
const APP = path.join(__dirname, '..', '..', 'app');

function descarca(url) {
  return new Promise((res, rej) => https.get(url, (r) => {
    if (r.statusCode !== 200) return rej(new Error(url + ' HTTP ' + r.statusCode));
    const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => res(Buffer.concat(b)));
  }).on('error', rej));
}

// Server local: fișierele aplicației din app/, pozele reale de pe site și PDF-urile făcute din ele.
async function pornesteServer() {
  const index = JSON.parse((await descarca(SITE + 'capturi/index.json')).toString());
  if (!index.zile.length) throw new Error('Nu există capturi pe site pentru test');
  index.zile = index.zile.slice(0, 1);
  const ziua = index.zile[0].zi;
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'meteo-'));
  const folder = path.join(site, 'capturi', ziua);
  fs.mkdirSync(folder, { recursive: true });
  for (const p of index.zile[0].poze) {
    fs.writeFileSync(path.join(folder, p.fisier), await descarca(`${SITE}capturi/${ziua}/${p.fisier}`));
  }
  if (index.zile[0].zip) fs.writeFileSync(path.join(folder, index.zile[0].zip), await descarca(`${SITE}capturi/${ziua}/${index.zile[0].zip}`));
  fs.writeFileSync(path.join(site, 'capturi', 'index.json'), JSON.stringify(index));
  const zi = index.zile[0];
  // PDF-urile se refac din poze; pe Windows nu există comanda zip, deci ZIP-ul rămâne cel de pe site.
  for (const p of zi.poze) {
    fs.writeFileSync(path.join(folder, p.pdf), pdfDinPng(fs.readFileSync(path.join(folder, p.fisier)), p.numePdf));
  }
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
    const alBazei = (statie) => zi.poze.filter((p) => p.statie === statie);
    const zip = path.join(desktop, zi.zip);
    const peDesktop = (nume) => path.join(desktop, nume);
    const curata = () => {
      for (const p of zi.poze) for (const n of [p.numePdf, `ANM_${zi.zi}_${p.fisier}`]) fs.rmSync(peDesktop(n), { force: true });
      fs.rmSync(zip, { force: true });
    };
    curata();

    const fereastra = await aplicatie.firstWindow();
    await fereastra.waitForSelector('.baza', { timeout: 60000 });
    await fereastra.screenshot({ path: path.join(__dirname, 'rezultat-desktop-baze.png') });
    if (await fereastra.locator('.baza').count() !== 4) throw new Error('Ecranul principal nu are 4 baze');

    // Fiecare bază: intrăm, descărcăm prima poză și PDF-ul ei, apoi "Baze" înapoi.
    const baze = { alexandria: 'ALEXANDRIA', rosiori: 'ROSIORII DE VEDE', videle: 'VIDELE', turnu: 'TURNU MAGURELE' };
    for (const [id, statie] of Object.entries(baze)) {
      if (!alBazei(statie).length) { console.log(`(${statie} nu are poze azi)`); continue; }
      await fereastra.click(`[data-baza=${id}]`);
      await fereastra.waitForSelector('.captura');
      const nume = await fereastra.getAttribute('.captura a[download]', 'download');
      const numePdf = await fereastra.getAttribute('.captura a.btn-pdf', 'download');
      const p = alBazei(statie).find((x) => x.numePdf === numePdf && nume.endsWith(x.fisier));
      if (!p) throw new Error(`Butoanele bazei ${statie} duc la altă bază: ${nume}, ${numePdf}`);
      await fereastra.click('.captura a[download]');
      const png = await asteaptaFisier(peDesktop(nume));
      if (png.subarray(1, 4).toString() !== 'PNG') throw new Error('Fișierul descărcat nu e PNG');
      await fereastra.click('.captura a.btn-pdf');
      const pdf = await asteaptaFisier(peDesktop(numePdf));
      if (!pdf.equals(fs.readFileSync(path.join(site, 'capturi', zi.zi, p.pdf)))) throw new Error('PDF diferit de cel publicat: ' + numePdf);
      console.log(`OK pe Desktop: ${nume} și ${numePdf}`);
      if (id === 'turnu') {
        fs.rmSync(peDesktop(nume)); fs.rmSync(peDesktop(numePdf));
        await fereastra.click('.miniatura');
        await fereastra.click('#viz-descarca');
        await asteaptaFisier(peDesktop(nume));
        await fereastra.click('#viz-descarca-pdf');
        await asteaptaFisier(peDesktop(numePdf));
        await fereastra.click('#viz-inchide');
        console.log('OK descărcare din fereastra mare (poză și PDF)');
      }
      await fereastra.click('#inapoi');
      await fereastra.waitForSelector('.baza');
    }

    await fereastra.click('a.btn-zip');
    const z = await asteaptaFisier(zip);
    if (z.subarray(0, 2).toString() !== 'PK') throw new Error('Fișierul descărcat nu e ZIP');
    console.log(`OK ZIP pe Desktop: ${path.basename(zip)} (${z.length} octeți)`);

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
