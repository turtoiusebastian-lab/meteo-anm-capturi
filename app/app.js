// Aplicația: ecranul principal cu cele 4 baze, apoi pozele bazei alese, pe ore.
// Adrese: #/2026-12-30 (bazele într-o zi) și #/2026-12-30/videle (pozele unei baze).
const INDEX_URL = 'capturi/index.json';
const ORA_PRINCIPALA = '07:00';

const BAZE = [
  { id: 'alexandria', statie: 'ALEXANDRIA', nume: 'Alexandria' },
  { id: 'rosiori', statie: 'ROSIORII DE VEDE', nume: 'Roșiorii de Vede' },
  { id: 'videle', statie: 'VIDELE', nume: 'Videle' },
  { id: 'turnu', statie: 'TURNU MAGURELE', nume: 'Turnu Măgurele' },
];
const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie',
  'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const ZILE_SAPT = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];

const continut = document.getElementById('continut');
let toateZilele = [];

const numeBaza = (statie) => (BAZE.find((b) => b.statie === statie) || { nume: statie }).nume;

function dataFrumoasa(zi) {
  const [a, l, z] = zi.split('-').map(Number);
  return `${ZILE_SAPT[new Date(a, l - 1, z).getDay()]}, ${z} ${LUNI[l - 1]} ${a}`;
}

function acumBucuresti() {
  const f = (limba, optiuni) => new Intl.DateTimeFormat(limba, { timeZone: 'Europe/Bucharest', ...optiuni }).format(new Date());
  return {
    zi: f('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }),
    ora: f('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
  };
}

function el(tag, attrs = {}, ...copii) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of copii.flat()) if (c) e.append(c);
  return e;
}

// Înlocuiește conținutul (replaceChildren nu există în WebView-ul vechi din Android 9).
function pune(parinte, ...copii) {
  parinte.textContent = '';
  for (const c of copii) if (c) parinte.append(c);
}

const pozeleBazei = (zi, baza) => zi.poze.filter((p) => p.statie === baza.statie)
  .sort((a, b) => (a.ora + a.facutLa).localeCompare(b.ora + b.facutLa));

function numePoza(zi, p) {
  return `ANM_${zi.zi}_${p.fisier}`;
}

// Fereastra în care pot apărea poze de la 07:00 se închide la 08:25.
function asteptamOra7(zi) {
  const acum = acumBucuresti();
  return zi.zi === acum.zi && acum.ora < '08:25';
}

function stareaBazei(zi, poze) {
  const la7 = poze.filter((p) => p.ora === ORA_PRINCIPALA).length;
  if (la7) return { tip: 'ok', text: `Ora 07:00 ✓ ${la7 === 1 ? 'o poză' : la7 + ' poze'}` };
  if (zi.vechi && poze.length) return { tip: 'vechi', text: `Poză de la ora ${poze[0].ora}` };
  if (asteptamOra7(zi)) return { tip: 'astept', text: 'Se așteaptă ora 07:00' };
  return { tip: 'lipsa', text: 'Fără poză de la ora 07:00' };
}

// --- Navigare ---

let pasi = 0;   // câte ecrane am deschis de la pornire, ca "Înapoi" să nu iasă din aplicație
function mergiLa(zi, baza, inLoc = false) {
  const adresa = `#/${zi}${baza ? '/' + baza : ''}`;
  if (inLoc) { history.replaceState(null, '', adresa); afiseaza(); } else { pasi++; location.hash = adresa; }
}
document.getElementById('inapoi').addEventListener('click', () => {
  if (pasi > 0) { pasi--; history.back(); } else mergiLa(ecran().zi.zi, null, true);
});
window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); afiseaza(); window.scrollTo(0, 0); });

function ecran() {
  const [, zi, baza] = location.hash.split('/');
  return {
    zi: toateZilele.find((z) => z.zi === zi) || toateZilele[0],
    baza: BAZE.find((b) => b.id === baza),
  };
}

function afiseaza() {
  if (!toateZilele.length) return;
  const { zi, baza } = ecran();
  document.getElementById('inapoi').hidden = !baza;
  document.getElementById('logo').hidden = !!baza;
  document.getElementById('titlu').textContent = baza ? baza.nume : 'Meteo ANM';
  const eAzi = zi.zi === acumBucuresti().zi;
  pune(document.getElementById('data'), dataFrumoasa(zi.zi), eAzi && el('span', { class: 'eticheta-azi' }, 'Azi'));
  pune(continut, alegeZiua(zi, baza), ...(baza ? ecranBaza(zi, baza) : ecranBaze(zi)));
}

function alegeZiua(zi, baza) {
  const i = toateZilele.indexOf(zi);
  const buton = (text, tinta, eticheta) => {
    const b = el('button', { class: 'btn btn-gri', 'aria-label': eticheta, onclick: () => mergiLa(tinta.zi, baza && baza.id, true) }, text);
    if (!tinta) b.disabled = true;
    return b;
  };
  const lista = el('select', { 'aria-label': 'Alege ziua', onchange: (e) => mergiLa(e.target.value, baza && baza.id, true) },
    toateZilele.map((z) => el('option', { value: z.zi }, dataFrumoasa(z.zi))));
  lista.value = zi.zi;
  return el('nav', { class: 'zile' },
    buton('‹', toateZilele[i + 1], 'Ziua dinainte'), lista, buton('›', toateZilele[i - 1], 'Ziua următoare'));
}

// --- Ecranul principal: cele 4 baze ---

function ecranBaze(zi) {
  return [
    el('div', { class: 'baze' }, BAZE.map((b) => {
      const stare = stareaBazei(zi, pozeleBazei(zi, b));
      return el('button', { class: 'baza', 'data-baza': b.id, onclick: () => mergiLa(zi.zi, b.id) },
        el('span', { class: 'baza-nume' }, b.nume),
        el('span', { class: 'baza-stare ' + stare.tip }, stare.text),
        el('span', { class: 'sageata', 'aria-hidden': 'true' }, '›'));
    })),
    zi.zip && el('p', { class: 'toate' }, el('a', { class: 'btn btn-gri btn-zip', href: `capturi/${zi.zi}/${zi.zip}`, download: zi.zip },
      'Descarcă pozele tuturor bazelor (ZIP)')),
  ].filter(Boolean);
}

// --- Ecranul unei baze: ora 07:00 mare, apoi celelalte ---

function butoane(zi, p, mic) {
  const baza = `capturi/${zi.zi}/`;
  const clasa = mic ? 'btn btn-mic' : 'btn';
  return el('div', { class: 'descarcari' },
    el('a', { class: clasa, href: baza + p.fisier, download: numePoza(zi, p) }, 'Descarcă poza'),
    p.pdf && el('a', { class: clasa + ' btn-pdf', href: baza + p.pdf, download: p.numePdf, title: p.numePdf }, 'Descarcă PDF'));
}

function captura(zi, p, titlu, mare) {
  return el('div', { class: mare ? 'captura mare' : 'captura' },
    el('button', { class: 'miniatura', title: 'Vezi mare', onclick: () => deschide(zi, p) },
      el('img', { src: `capturi/${zi.zi}/${p.fisier}`, alt: `${numeBaza(p.statie)}, ${p.data} ora ${p.ora}`, loading: 'lazy' })),
    el('div', { class: 'jos' },
      el('div', { class: 'nume' }, titlu),
      el('div', { class: 'ora' }, `făcută la ${p.facutLa}`)),
    butoane(zi, p, !mare));
}

function ecranBaza(zi, baza) {
  const poze = pozeleBazei(zi, baza);
  const laOra7 = poze.filter((p) => p.ora === ORA_PRINCIPALA);
  const principala = laOra7[0] || poze.find((p) => p.principala && (zi.vechi || p.ora > ORA_PRINCIPALA));
  const sectiuni = [];

  if (!laOra7.length && !zi.vechi) {
    sectiuni.push(el('p', { class: 'nota-ora7' }, asteptamOra7(zi)
      ? 'Poza de la ora 07:00 nu a apărut încă. ANM publică datele la câteva minute după 07:00.'
      : `Nu există poză de la ora 07:00: ANM nu a publicat ${baza.nume} la ora aceea sau robotul nu a putut face poza.`));
  }
  if (principala) {
    sectiuni.push(el('section', { class: 'principala' },
      el('h2', {}, `Ora ${principala.ora}`), captura(zi, principala, `${baza.nume}, ora ${principala.ora}`, true)));
  }
  if (laOra7.length > 1) {
    sectiuni.push(el('section', {}, el('h2', {}, 'Alte poze de la ora 07:00'),
      el('div', { class: 'grila' }, laOra7.slice(1).map((p, i) => captura(zi, p, `Ora 07:00, poza ${i + 2}`)))));
  }
  const altele = poze.filter((p) => p !== principala && p.ora !== ORA_PRINCIPALA);
  if (altele.length) {
    sectiuni.push(el('section', {}, el('h2', {}, 'Celelalte ore'),
      el('div', { class: 'grila' }, altele.map((p) => captura(zi, p, `Ora ${p.ora}`)))));
  }
  if (!poze.length) sectiuni.push(el('p', { class: 'stare' }, 'Nu există poze pentru această zi.'));
  return sectiuni;
}

let actualizatLa = null;

async function incarca() {
  try {
    const r = await fetch(INDEX_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const index = await r.json();
    actualizatLa = index.actualizat || '';
    toateZilele = index.zile || [];
    if (toateZilele.length) afiseaza();
    else pune(continut, el('p', { class: 'stare' }, 'Încă nu există poze. Robotul le face în fiecare noapte.'));
  } catch (e) {
    pune(continut, el('p', { class: 'stare' }, 'Nu am putut încărca pozele. Verifică internetul și încearcă din nou.'));
    console.error(e);
  }
}

// Vizualizare mare
const dialog = document.getElementById('vizualizare');
function deschide(zi, p) {
  const baza = `capturi/${zi.zi}/`;
  document.getElementById('viz-img').src = baza + p.fisier;
  document.getElementById('viz-titlu').textContent = `${numeBaza(p.statie)} · ora ${p.ora} · ${dataFrumoasa(zi.zi)}`;
  const poza = document.getElementById('viz-descarca');
  poza.href = baza + p.fisier;
  poza.setAttribute('download', numePoza(zi, p));
  const pdf = document.getElementById('viz-descarca-pdf');
  pdf.hidden = !p.pdf;
  if (p.pdf) {
    pdf.href = baza + p.pdf;
    pdf.setAttribute('download', p.numePdf);
  }
  dialog.showModal();
}
document.getElementById('viz-inchide').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

// Aplicațiile de sine stătătoare (Android și Windows) deschid această pagină în interiorul lor.
const UA = navigator.userAgent;
const inAplicatieAndroid = /MeteoANM-Android/.test(UA) && window.AplicatieAndroid;
const inAplicatieDesktop = /MeteoANM-Desktop/.test(UA);
const butonAplicatie = document.getElementById('instaleaza');
const LINK_APK = 'https://github.com/turtoiusebastian-lab/meteo-anm-capturi/releases/latest/download/MeteoANM.apk';
const LINK_WINDOWS = 'https://github.com/turtoiusebastian-lab/meteo-anm-capturi/releases/latest/download/MeteoANM-Setup.exe';

if (inAplicatieAndroid || inAplicatieDesktop) butonAplicatie.hidden = true;

// În aplicația Android, butoanele "Descarcă" trimit fișierul aplicației, care pune pozele
// în Galerie (Imagini/Meteo ANM), iar PDF-urile și ZIP-ul în Descărcări/Meteo ANM.
// Prima versiune a aplicației Android nu știe să salveze PDF-uri: propunem actualizarea.
if (inAplicatieAndroid) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[download]');
    if (!a) return;
    e.preventDefault();
    if (/\.pdf$/.test(a.getAttribute('href')) && !window.AplicatieAndroid.versiune) {
      dialog.close();
      arataActualizare();
      return;
    }
    window.AplicatieAndroid.descarca(a.href, a.getAttribute('download') || '');
    window.aratMesaj('Se descarcă...');
  });
}

// Mesaj scurt jos pe ecran (îl folosesc și aplicațiile Android/Windows după o descărcare).
let temporizatorMesaj;
window.aratMesaj = (text, eroare = false) => {
  let m = document.getElementById('mesaj');
  if (!m) {
    m = el('div', { id: 'mesaj', role: 'status', 'aria-live': 'polite' });
    document.body.append(m);
  }
  m.textContent = text;
  m.className = eroare ? 'vizibil eroare' : 'vizibil';
  clearTimeout(temporizatorMesaj);
  temporizatorMesaj = setTimeout(() => { m.className = ''; }, 4500);
};

// Butonul "Înapoi" al telefonului închide întâi ferestrele deschise.
window.inchideFereastra = () => {
  for (const d of document.querySelectorAll('dialog[open]')) { d.close(); return true; }
  return false;
};

// În browser: butonul duce la descărcarea aplicației potrivite.
const ajutor = document.getElementById('ajutor-instalare');
document.getElementById('ajutor-inchide').addEventListener('click', () => ajutor.close());
function arataActualizare() {
  document.getElementById('ajutor-titlu').textContent = 'Actualizează aplicația';
  document.getElementById('ajutor-text').innerHTML = `
    <p>Pentru PDF ai nevoie de versiunea nouă a aplicației. Pozele se descarcă în continuare și din aceasta.</p>
    <a class="btn btn-mare" href="${LINK_APK}">Descarcă versiunea nouă (APK)</a>
    <p class="nota">Dacă telefonul nu o instalează peste cea veche, dezinstalează întâi aplicația veche.
    Pozele salvate în telefon rămân.</p>`;
  ajutor.showModal();
}
butonAplicatie.addEventListener('click', () => {
  const android = /Android/.test(UA);
  const iphone = /iPhone|iPad|iPod/.test(UA);
  const linkAndroid = `<a class="btn btn-mare" href="${LINK_APK}">Descarcă pentru Android (APK)</a>
    <p class="nota">După descărcare, deschide fișierul <b>MeteoANM.apk</b> și apasă <b>Instalează</b>.
    Telefonul poate cere o singură dată să permiți instalarea din această sursă (nu e din Magazin Play): apasă <b>Setări</b> → activează <b>Permite</b> → înapoi → <b>Instalează</b>.</p>`;
  const linkWindows = `<a class="btn btn-mare" href="${LINK_WINDOWS}">Descarcă pentru Windows</a>
    <p class="nota">Deschide <b>MeteoANM-Setup.exe</b>. Dacă Windows arată „Windows a protejat computerul”,
    apasă <b>Mai multe informații</b> → <b>Rulează oricum</b>. Aplicația apare pe desktop și în meniul Start.</p>`;
  let html;
  if (android) html = linkAndroid;
  else if (iphone) html = '<p>Pentru iPhone nu există încă aplicație separată. Poți folosi pagina aceasta în Safari.</p>';
  else html = linkWindows + '<hr>' + linkAndroid;
  document.getElementById('ajutor-text').innerHTML = html;
  ajutor.showModal();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

incarca();

// Dacă aplicația a rămas deschisă (de ex. peste noapte), verificăm singuri dacă au apărut
// poze noi: la fiecare 5 minute și de fiecare dată când fereastra redevine vizibilă.
async function verificaPozeNoi() {
  if (actualizatLa === null) return;
  if (document.querySelector('dialog[open]')) return;
  try {
    const r = await fetch(INDEX_URL, { cache: 'no-store' });
    if (!r.ok) return;
    const index = await r.json();
    if ((index.actualizat || '') !== actualizatLa) location.reload();   // adresa păstrează ecranul deschis
  } catch (e) { /* fără internet: încercăm data viitoare */ }
}
setInterval(verificaPozeNoi, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) verificaPozeNoi(); });
window.addEventListener('focus', verificaPozeNoi);
