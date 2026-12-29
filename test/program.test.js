// Teste pentru programul pozelor: deciziile robotului și o noapte întreagă simulată.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PROGRAM, deFacut, totulGata, ceUrmeaza, oraRomaniei } = require('../scripts/program');
const { construiesteIndex } = require('../scripts/build-index');

const BAZE = ['ALEXANDRIA', 'ROSIORII DE VEDE', 'VIDELE', 'TURNU MAGURELE'];
const text = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

// Simulează o noapte minut cu minut. ANM publică ora H la H:intarziere. Rulările pornesc la "porniri"
// (minute față de miezul nopții) și stau la rând ca pe GitHub: cel mult una activă și una în așteptare.
function noapte({ porniri, intarziere = 12, publica = () => true, cade = () => false, mergeCaptura = () => true }) {
  const poze = [];
  let activ = null;      // { pornit, pana }
  let laRand = false;
  let schimburi = 0;
  let varstaMax = 0;
  for (let t = -8 * 60; t < 12 * 60; t++) {
    if (porniri.includes(t)) laRand = true;
    if (activ && cade(t)) activ = null;
    if (!activ && laRand) { activ = { pornit: t + 2, pana: t + 2 }; laRand = false; }
    if (!activ || t < activ.pana) continue;
    const m = (t + 1440) % 1440;
    const acum = { minute: m, ziAnm: t < 0 ? 'ieri' : 'azi' };
    const varsta = t - activ.pornit;
    varstaMax = Math.max(varstaMax, varsta);
    const pas = ceUrmeaza(acum, varsta, t >= 0 && totulGata(BAZE, poze));
    if (pas.fa === 'asteapta') { activ.pana = t + Math.ceil(pas.minute); continue; }
    if (pas.fa === 'schimb') { laRand = true; schimburi++; activ = null; continue; }
    if (pas.fa === 'stop') { activ = null; continue; }
    if (m >= 410 && !activ.rezerva && pas.fa === 'verifica') { activ.rezerva = true; laRand = true; }
    const ora = Math.floor((t - intarziere) / 60);
    const publicate = {};
    for (const b of BAZE) if (publica(b, ora)) publicate[b] = { data: ora >= 0 ? 'azi' : 'ieri', ora: text(((ora + 24) % 24) * 60) };
    const cerute = deFacut(BAZE, publicate, poze, acum);
    for (const b of cerute) if (mergeCaptura(b, t)) poze.push({ statie: b, ora: publicate[b].ora, facutLa: text(m) });
    if (pas.fa === 'rezerva') activ = null; else activ.pana = t + (cerute.length ? 3 : 1);
  }
  const la = (b, o) => poze.filter((p) => p.statie === b && p.ora === `0${o}:00`).length;
  return { poze, la, schimburi, varstaMax };
}
const verificaComplet = (r) => {
  for (const b of BAZE) for (const [o, nr] of Object.entries(PROGRAM)) assert.equal(r.la(b, o), nr, `${b} ora ${o}`);
};

test('noapte normală, orice oră de pornire între 18:00 și 02:00', () => {
  for (let p = -6 * 60; p <= 2 * 60; p += 7) {
    const r = noapte({ porniri: [p] });
    verificaComplet(r);
    assert.ok(r.varstaMax < 345, `rulare prea lungă la pornirea ${p}: ${r.varstaMax}`);
    assert.equal(r.poze.length, BAZE.length * 9);
  }
});

test('ANM publică la 3 până la 35 de minute după oră', () => {
  for (const intarziere of [3, 8, 15, 25, 35]) {
    const r = noapte({ porniri: [-120], intarziere });
    for (const b of BAZE) assert.ok(r.la(b, 7) >= 3, `întârziere ${intarziere}: ${r.la(b, 7)} poze`);
  }
});

test('GitHub pornește robotul foarte târziu: ora 07:00 tot iese', () => {
  for (const p of [200, 272, 400, 430, 460]) for (const b of BAZE) assert.ok(noapte({ porniri: [p] }).la(b, 7) >= 2, `pornire ${p}`);
});

test('o bază nepublicată de ANM nu le strică pe celelalte (27 decembrie 2026)', () => {
  const r = noapte({ porniri: [-60], publica: (b, o) => b !== 'VIDELE' || o >= 9 });
  for (const b of BAZE.filter((x) => x !== 'VIDELE')) assert.equal(r.la(b, 7), 4);
  assert.equal(r.la('VIDELE', 7), 0);
  const tarziu = noapte({ porniri: [-60, 560], publica: (b, o) => b !== 'VIDELE' || o >= 9 });
  assert.equal(tarziu.la('VIDELE', 9), 1);
});

test('robotul cade la 07:00: rezerva de la rând continuă', () => {
  for (const c of [405, 421, 433, 450]) {
    const r = noapte({ porniri: [-60, 300], cade: (t) => t === c });
    for (const b of BAZE) assert.equal(r.la(b, 7), 4, `cade la ${c}`);
  }
});

test('capturile eșuează 25 de minute după 07:00: se reiau', () => {
  const r = noapte({ porniri: [-60], mergeCaptura: (b, t) => t < 420 || t > 457 });
  for (const b of BAZE) assert.ok(r.la(b, 7) >= 3);
});

test('ziua, robotul nu stă degeaba', () => {
  for (const m of [12 * 60, 15 * 60, 17 * 60 + 30]) assert.equal(ceUrmeaza({ minute: m }, 0, false).fa, 'stop');
});

test('datele de ieri nu se pun la azi', () => {
  const acum = { minute: 125, ziAnm: '30-12-2026' };
  assert.deepEqual(deFacut(['VIDELE'], { VIDELE: { data: '29-12-2026', ora: '02:00' } }, [], acum), []);
  assert.deepEqual(deFacut(['VIDELE'], { VIDELE: { data: '30-12-2026', ora: '02:00' } }, [], acum), ['VIDELE']);
});

test('ora României, iarna și vara', () => {
  assert.equal(oraRomaniei(new Date('2026-12-30T05:10:00Z')).text, '07:10');
  assert.equal(oraRomaniei(new Date('2027-07-01T04:10:00Z')).text, '07:10');
  assert.equal(oraRomaniei(new Date('2026-12-29T22:30:00Z')).zi, '2026-12-30');
});

test('arhiva: toate pozele 5 zile, apoi doar cea principală; formatul vechi se păstrează', () => {
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'arhiva-'));
  try {
    for (let z = 1; z <= 7; z++) {
      const f = path.join(a, 'capturi', `2027-01-0${z}`);
      fs.mkdirSync(f, { recursive: true });
      const poze = [['06:00', '06:15'], ['07:00', '07:12'], ['07:00', '07:22']].map(([ora, facutLa], i) => ({ statie: 'VIDELE', ora, facutLa, fisier: `v${i}.png` }));
      for (const p of poze) fs.writeFileSync(path.join(f, p.fisier), 'x');
      if (z === 1) {
        fs.writeFileSync(path.join(f, 'ANM_x.zip'), 'x');
        fs.writeFileSync(path.join(f, 'info.json'), JSON.stringify({ zi: '2027-01-01', facutLa: '2027-01-01 04:40', statii: [{ statie: 'VIDELE', ora: '04:00', fisier: 'v0.png' }] }));
      } else fs.writeFileSync(path.join(f, 'info.json'), JSON.stringify({ zi: `2027-01-0${z}`, poze }));
    }
    construiesteIndex(a); construiesteIndex(a);
    const { zile } = JSON.parse(fs.readFileSync(path.join(a, 'capturi', 'index.json'), 'utf8'));
    assert.deepEqual(zile.map((z) => z.poze.length), [3, 3, 3, 3, 3, 1, 1]);
    assert.equal(zile[0].poze.find((p) => p.principala).facutLa, '07:12');
    assert.equal(zile[5].poze[0].fisier, 'v1.png');
    assert.deepEqual([zile[6].vechi, zile[6].poze[0].facutLa, zile[6].poze[0].principala], [true, '04:40', true]);
    assert.deepEqual(fs.readdirSync(path.join(a, 'capturi', '2027-01-01')).sort(), ['info.json', 'v0.png']);
  } finally { fs.rmSync(a, { recursive: true, force: true }); }
});
