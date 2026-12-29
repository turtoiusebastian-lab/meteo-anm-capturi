// Face capturi de ecran ale situației meteo ANM pentru stațiile alese.
// Rulare: node scripts/capture.js [folderIesire]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL_ANM = 'https://www.meteoromania.ro/';
const STATII = [
  { id: 'alexandria', nume: 'ALEXANDRIA', fisier: 'Alexandria' },
  { id: 'rosiorii-de-vede', nume: 'ROSIORII DE VEDE', fisier: 'Rosiorii-de-Vede' },
  { id: 'videle', nume: 'VIDELE', fisier: 'Videle' },
  { id: 'turnu-magurele', nume: 'TURNU MAGURELE', fisier: 'Turnu-Magurele' },
];

const LATIME = 1600;   // lățimea ferestrei browserului
const INALTIME = 840;  // înălțimea capturii

async function capteazaStatie(browser, statie, folder) {
  const page = await browser.newPage({ viewport: { width: LATIME, height: INALTIME }, locale: 'ro-RO', timezoneId: 'Europe/Bucharest' });
  try {
    return await capteazaInPagina(page, statie, folder);
  } finally {
    await page.close().catch(() => {});
  }
}

async function capteazaInPagina(page, statie, folder) {
  // Păstrăm o referință la harta Leaflet ca să putem deschide fereastra stației.
  await page.addInitScript(() => {
    let _L;
    Object.defineProperty(window, 'L', {
      configurable: true,
      get() { return _L; },
      set(v) {
        _L = v;
        if (!v || typeof v !== 'object') return;
        let _Map;
        try {
          Object.defineProperty(v, 'Map', {
            configurable: true, enumerable: true,
            get() { return _Map; },
            set(M) { _Map = M; if (M && M.addInitHook) M.addInitHook(function () { window.__hartaANM = this; }); },
          });
        } catch (e) { /* ignorăm */ }
      },
    });
  });

  await page.goto(URL_ANM, { waitUntil: 'networkidle', timeout: 120000 });
  await page.waitForFunction(() => window.__hartaANM && document.querySelectorAll('.leaflet-marker-icon.iconMeteo').length > 0, null, { timeout: 60000 });

  // Ascundem ce nu apare în exemple: bannerul de cookies, bara neagră de
  // controale a hărții și butonul de accesibilitate.
  await page.addStyleTag({ content: [
    '#catapult-cookie-bar,.cookie-bar,#cookie-law-info-bar{display:none!important}',
    '.meteomap_controls{display:none!important}',
    '.onetap-container-toggle,.onetap-toggle{display:none!important}',
  ].join('\n') });

  // 1) Cardurile de jos: alegem stația din listă, ca un utilizator.
  await page.locator('#selectStatie').evaluate((el, id) => {
    const $ = window.jQuery;
    $(el).val(id).trigger('change');
    $(el).trigger({ type: 'select2:select', params: { data: { id } } });
  }, statie.id);
  await page.waitForTimeout(1500);

  // 2) Harta: mărim pe zona Teleorman (la zoom mare apar toate stațiile),
  //    apoi centrăm pe stație și deschidem fereastra ei.
  await page.evaluate(() => window.__hartaANM.setView([44.0, 25.2], 9, { animate: false }));
  await page.waitForTimeout(1500);
  const rezultat = await page.evaluate((nume) => {
    const map = window.__hartaANM;
    let gasit = null;
    map.eachLayer((l) => {
      if (gasit || !(l instanceof L.Marker) || !l.getPopup()) return;
      const c = String(l.getPopup().getContent());
      if (c.includes('<b>' + nume + '</b>')) gasit = l;
    });
    if (!gasit) return { ok: false };
    const ll = gasit.getLatLng();
    map.setView(ll, 9, { animate: false });
    const size = map.getSize();
    // stația în stânga-jos a hărții, ca în exemple (fereastra se deschide deasupra ei)
    const tinta = L.point(260, size.y - 190);
    const acum = map.latLngToContainerPoint(ll);
    map.panBy(acum.subtract(tinta), { animate: false });
    gasit.openPopup();
    const txt = String(gasit.getPopup().getContent());
    const m = txt.match(/(\d{2}-\d{2}-\d{4})&nbsp;ora&nbsp;(\d{2}:\d{2})/);
    return { ok: true, data: m ? m[1] : null, ora: m ? m[2] : null };
  }, statie.nume);
  if (!rezultat.ok) throw new Error('Nu am găsit stația pe hartă: ' + statie.nume);

  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(2500); // dăm timp hărții să încarce dalele

  // 3) Captura: partea de jos a hărții + bara albastră cu cele 4 carduri.
  const slider = page.locator('.situatiameteo-slider');
  await slider.scrollIntoViewIfNeeded();
  const box = await page.evaluate(() => {
    const s = document.querySelector('.situatiameteo-slider').getBoundingClientRect();
    return { bottom: s.bottom + window.scrollY };
  });
  const jos = Math.round(box.bottom + 30);
  const sus = jos - INALTIME;
  await page.evaluate((y) => window.scrollTo(0, y), sus);
  await page.waitForTimeout(800);

  // Verificăm că primul card din bara de jos este chiar stația cerută.
  const primulCard = await page.evaluate(() => {
    const slider = document.querySelector('.situatiameteo-slider');
    const stanga = slider.getBoundingClientRect().left;
    let primul = null;
    for (const li of slider.querySelectorAll('ul.slides > li')) {
      const r = li.getBoundingClientRect();
      if (r.width > 0 && r.left >= stanga - 5 && (!primul || r.left < primul.left)) primul = { id: li.id, left: r.left };
    }
    if (!primul) return null;
    const m = document.getElementById(primul.id).textContent.match(/(\d{2}-\d{2}-\d{4})\s*ora\s*(\d{2}:\d{2})/);
    return { id: primul.id, data: m && m[1], ora: m && m[2] };
  });
  if (!primulCard || primulCard.id !== statie.id) throw new Error(`Primul card este „${primulCard && primulCard.id}”, nu „${statie.id}”`);
  // Ora trebuie să fie aceeași pe hartă și pe card, altfel poza ar fi înșelătoare.
  if (!rezultat.ora || primulCard.ora !== rezultat.ora || primulCard.data !== rezultat.data) {
    throw new Error(`Harta arată ${rezultat.data} ${rezultat.ora}, iar cardul ${primulCard.data} ${primulCard.ora}`);
  }

  const fisier = path.join(folder, `${statie.fisier}.png`);
  await page.screenshot({ path: fisier });
  return { statie: statie.nume, fisier: path.basename(fisier), data: rezultat.data, ora: rezultat.ora };
}

const cuLimita = (promisiune, ms, mesaj) => {
  let t;
  return Promise.race([promisiune, new Promise((_, nu) => { t = setTimeout(() => nu(new Error(mesaj)), ms); })])
    .finally(() => clearTimeout(t));
};

// Face capturile pentru stațiile date. Fiecare stație e independentă: dacă una nu merge
// (de ex. ANM nu a publicat-o), celelalte se păstrează.
// Întoarce [{ statie, fisier, data, ora }] doar pentru cele reușite.
async function captureazaStatii(statii, folder) {
  fs.mkdirSync(folder, { recursive: true });
  const rezultate = [];
  for (const s of statii) {
    for (let incercare = 1; incercare <= 2; incercare++) {
      let browser;
      try {
        browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
        const r = await cuLimita(capteazaStatie(browser, s, folder), 150000, 'Captura a durat prea mult');
        rezultate.push(r);
        console.log('OK', JSON.stringify(r));
        break;
      } catch (e) {
        console.error(`[${s.nume}] încercarea ${incercare} a eșuat: ${e.message}`);
      } finally {
        if (browser) await cuLimita(browser.close(), 15000, 'închidere').catch(() => {});
      }
    }
  }
  return rezultate;
}

// Ce oră arată acum ANM pentru fiecare stație: { 'VIDELE': { data: '29-12-2026', ora: '07:00' }, ... }.
// O stație lipsește din rezultat dacă ANM nu a publicat-o. Aruncă eroare dacă lista nu se poate citi.
async function orePublicate() {
  const r = await fetch(`${URL_ANM}wp-content/plugins/meteo/json/situatia-meteo.php?zoom=3&_=${Date.now()}`,
    { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const ore = {};
  for (const { properties: p } of (await r.json()).features) {
    const m = /(\d{2}-\d{2}-\d{4})&nbsp;ora&nbsp;(\d{2}:\d{2})/.exec(p.actualizat);
    if (m && STATII.some((s) => s.nume === p.nume)) ore[p.nume] = { data: m[1], ora: m[2] };
  }
  return ore;
}

if (require.main === module) {
  captureazaStatii(STATII, process.argv[2] || 'out').then((r) => process.exit(r.length === STATII.length ? 0 : 1));
}
module.exports = { STATII, captureazaStatii, orePublicate };
