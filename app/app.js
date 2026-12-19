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
  antet.append(el('a', { class: 'btn', href: `${baza}ANM_${zi.zi}.zip`, download: `ANM_${zi.zi}.zip` }, 'Descarcă toate 4 (ZIP)'));

  const grila = el('div', { class: 'grila' });
  for (const s of zi.statii) {
    const src = baza + s.fisier;
    const nume = NUME_FRUMOASE[s.statie] || s.statie;
    const img = el('img', { src, alt: `Situația meteo ${nume}, ${s.data} ora ${s.ora}`, loading: 'lazy' });
    grila.append(el('div', { class: 'captura' },
      el('button', { class: 'miniatura', title: 'Vezi mare', onclick: () => deschide(src, nume, zi.zi, s.fisier) }, img),
      el('div', { class: 'jos' },
        el('div', {}, el('div', { class: 'nume' }, nume), el('div', { class: 'ora' }, `${s.data} ora ${s.ora}`)),
        el('a', { class: 'btn btn-mic', href: src, download: numeDescarcare(zi.zi, { fisier: s.fisier }) }, 'Descarcă'))));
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

async function incarca() {
  const stare = document.getElementById('stare');
  try {
    const r = await fetch(INDEX_URL, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const index = await r.json();
    toateZilele = index.zile || [];
    stare.remove();
    if (!toateZilele.length) {
      continut.append(el('p', { class: 'stare' }, 'Încă nu există capturi. Prima se face mâine la ora 05:00.'));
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
function deschide(src, nume, zi, fisier) {
  document.getElementById('viz-img').src = src;
  document.getElementById('viz-titlu').textContent = `${nume} · ${dataFrumoasa(zi)}`;
  const d = document.getElementById('viz-descarca');
  d.href = src;
  d.setAttribute('download', numeDescarcare(zi, { fisier }));
  dialog.showModal();
}
document.getElementById('viz-inchide').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

// Instalare ca aplicație.
// Chrome/Edge oferă instalarea direct (evenimentul beforeinstallprompt). Când nu o oferă
// (alt browser, iPhone, aplicație deja instalată), arătăm pașii de urmat.
let promptInstalare = null;
const butonInstalare = document.getElementById('instaleaza');
const ruleazaCaAplicatie = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (ruleazaCaAplicatie) butonInstalare.hidden = true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptInstalare = e;
});
window.addEventListener('appinstalled', () => {
  promptInstalare = null;
  butonInstalare.hidden = true;
});

function pasiInstalare() {
  const ua = navigator.userAgent;
  const iphone = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const edge = /Edg\//.test(ua);
  const samsung = /SamsungBrowser/.test(ua);
  const firefox = /Firefox\//.test(ua);
  if (iphone) return `<ol>
    <li>Deschide pagina în <b>Safari</b>.</li>
    <li>Apasă butonul <b>Partajează</b> (pătratul cu săgeata în sus).</li>
    <li>Alege <b>Adaugă pe ecranul principal</b>, apoi <b>Adaugă</b>.</li></ol>`;
  if (android && samsung) return `<ol>
    <li>Apasă meniul <b>☰</b> din colțul de jos.</li>
    <li>Alege <b>Adăugare pagină la</b> → <b>Ecran Acasă</b>.</li></ol>`;
  if (android && firefox) return `<ol>
    <li>Apasă meniul <b>⋮</b>.</li>
    <li>Alege <b>Instalează</b> sau <b>Adaugă pe ecranul principal</b>.</li></ol>`;
  if (android) return `<ol>
    <li>Deschide pagina în <b>Chrome</b>.</li>
    <li>Apasă meniul <b>⋮</b> din dreapta sus.</li>
    <li>Alege <b>Instalează aplicația</b> sau <b>Adaugă pe ecranul de pornire</b>, apoi <b>Instalează</b>.</li></ol>`;
  if (edge) return `<ol>
    <li>Apasă meniul <b>…</b> din dreapta sus.</li>
    <li>Alege <b>Aplicații</b> → <b>Instalează acest site ca aplicație</b>.</li>
    <li>Confirmă cu <b>Instalare</b>.</li></ol>`;
  if (firefox) return `<p>Firefox pe calculator nu poate instala aplicații. Deschide adresa în <b>Chrome</b> sau <b>Edge</b> și apasă din nou <b>Instalează aplicația</b>.</p>`;
  return `<ol>
    <li>Apasă iconița de instalare din dreapta barei de adrese (un monitor cu o săgeată), <b>sau</b></li>
    <li>apasă meniul <b>⋮</b> din dreapta sus → <b>Transmite, salvează și trimite</b> → <b>Instalează pagina ca aplicație</b>.</li>
    <li>Confirmă cu <b>Instalează</b>.</li></ol>`;
}

const ajutor = document.getElementById('ajutor-instalare');
document.getElementById('ajutor-inchide').addEventListener('click', () => ajutor.close());

butonInstalare.addEventListener('click', async () => {
  if (promptInstalare) {
    const p = promptInstalare;
    promptInstalare = null;
    p.prompt();
    const { outcome } = await p.userChoice;
    if (outcome === 'accepted') butonInstalare.hidden = true;
    return;
  }
  document.getElementById('ajutor-text').innerHTML = pasiInstalare();
  ajutor.showModal();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

incarca();
