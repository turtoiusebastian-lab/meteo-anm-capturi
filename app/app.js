// Aplicația: citește lista de zile și arată cele 4 capturi pentru fiecare zi.
const INDEX_URL = 'capturi/index.json';
const ZILE_PE_PAGINA = 7;

const NUME_FRUMOASE = {
  'ALEXANDRIA': 'Alexandria',
  'ROSIORII DE VEDE': 'Roșiorii de Vede',
  'VIDELE': 'Videle',
  'TURNU MAGURELE': 'Turnu Măgurele',
};
const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie',
  'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const ZILE_SAPT = ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'];

const continut = document.getElementById('continut');
let toateZilele = [];
let afisate = 0;

function dataFrumoasa(zi) {
  const [a, l, z] = zi.split('-').map(Number);
  const d = new Date(a, l - 1, z);
  return `${ZILE_SAPT[d.getDay()]}, ${z} ${LUNI[l - 1]} ${a}`;
}

function aziBucuresti() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(new Date());
}

function el(tag, attrs = {}, ...copii) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of copii) e.append(c);
  return e;
}

function numeDescarcare(zi, statie) {
  return `ANM_${zi}_${statie.fisier}`;
}

function cardZi(zi) {
  const baza = `capturi/${zi.zi}/`;
  const antet = el('div', { class: 'zi-antet' },
    el('h2', {}, dataFrumoasa(zi.zi)));
  if (zi.zi === aziBucuresti()) antet.append(el('span', { class: 'eticheta-azi' }, 'Azi'));
  const ora = zi.statii[0] && zi.statii[0].ora;
  antet.append(el('span', { class: 'detaliu' }, `date ANM de la ora ${ora || '?'}`));
  // Poza trebuie făcută cel târziu la 05:00; dacă robotul a întârziat, spunem clar.
  const oraFacut = zi.facutLa ? zi.facutLa.slice(11, 16) : '';
  if (oraFacut && oraFacut > '05:00') {
    antet.append(el('span', { class: 'eticheta-tarziu' }, `făcută târziu, la ${oraFacut}`));
  }
  antet.append(el('a', { class: 'btn', href: `${baza}ANM_${zi.zi}.zip`, download: `ANM_${zi.zi}.zip` }, 'Descarcă toate 4 (ZIP)'));

  const grila = el('div', { class: 'grila' });
  for (const s of zi.statii) {
    const src = baza + s.fisier;
    const nume = NUME_FRUMOASE[s.statie] || s.statie;
    const img = el('img', { src, alt: `Situația meteo ${nume}, ${s.data} ora ${s.ora}`, loading: 'lazy' });
    grila.append(el('div', { class: 'captura' },
      el('button', { class: 'miniatura', title: 'Vezi mare', onclick: () => deschide(zi, s, nume) }, img),
      el('div', { class: 'jos' },
        el('div', { class: 'nume' }, nume), el('div', { class: 'ora' }, `${s.data} ora ${s.ora}`)),
      el('div', { class: 'descarcari' },
        el('a', { class: 'btn btn-mic', href: src, download: numeDescarcare(zi.zi, s) }, 'Descarcă poza'),
        ...(s.pdf ? [el('a', { class: 'btn btn-mic btn-pdf', href: baza + s.pdf, download: s.numePdf, title: s.numePdf }, 'Descarcă PDF')] : []))));
  }
  return el('section', { class: 'zi' }, antet, grila);
}

function afiseazaMaiMulte() {
  const buton = document.querySelector('.mai-multe');
  if (buton) buton.remove();
  const urmatoarele = toateZilele.slice(afisate, afisate + ZILE_PE_PAGINA);
  for (const zi of urmatoarele) continut.append(cardZi(zi));
  afisate += urmatoarele.length;
  if (afisate < toateZilele.length) {
    continut.append(el('button', { class: 'btn btn-gri mai-multe', onclick: afiseazaMaiMulte }, 'Arată zilele mai vechi'));
  }
}

let actualizatLa = null;

async function incarca() {
  const stare = document.getElementById('stare');
  try {
    const r = await fetch(INDEX_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const index = await r.json();
    actualizatLa = index.actualizat || '';
    toateZilele = index.zile || [];
    stare.remove();
    if (!toateZilele.length) {
      continut.append(el('p', { class: 'stare' }, 'Încă nu există capturi. Robotul le face în fiecare dimineață, până la ora 05:00.'));
      return;
    }
    afiseazaMaiMulte();
  } catch (e) {
    stare.textContent = 'Nu am putut încărca lista de capturi. Verifică conexiunea la internet și încearcă din nou.';
    console.error(e);
  }
}

// Vizualizare mare
const dialog = document.getElementById('vizualizare');
function deschide(zi, s, nume) {
  const baza = `capturi/${zi.zi}/`;
  document.getElementById('viz-img').src = baza + s.fisier;
  document.getElementById('viz-titlu').textContent = `${nume} · ${dataFrumoasa(zi.zi)}`;
  const poza = document.getElementById('viz-descarca');
  poza.href = baza + s.fisier;
  poza.setAttribute('download', numeDescarcare(zi.zi, s));
  const pdf = document.getElementById('viz-descarca-pdf');
  pdf.hidden = !s.pdf;
  if (s.pdf) {
    pdf.href = baza + s.pdf;
    pdf.setAttribute('download', s.numePdf);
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
    if ((index.actualizat || '') !== actualizatLa) location.reload();
  } catch (e) { /* fără internet: încercăm data viitoare */ }
}
setInterval(verificaPozeNoi, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) verificaPozeNoi(); });
window.addEventListener('focus', verificaPozeNoi);
