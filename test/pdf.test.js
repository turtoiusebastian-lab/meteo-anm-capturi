// Teste pentru PDF-uri: numele, pagina și conținutul. Rulare: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { dataCuPuncte, titluPdf, numePdf, pdfDinPng, adaugaPdfuri } = require('../scripts/pdf');

function png(latime, inaltime, culoare = 2) {
  const canale = culoare === 6 ? 4 : 3;
  const randuri = Buffer.alloc(inaltime * (1 + latime * canale), 0);
  for (let i = 0; i < randuri.length; i++) if (i % (1 + latime * canale)) randuri[i] = (i * 37) % 256;
  const bucata = (tip, date) => {
    const b = Buffer.alloc(12 + date.length);
    b.writeUInt32BE(date.length, 0); b.write(tip, 4, 'latin1'); date.copy(b, 8);
    return b;   // fără sumă de control: generatorul nu o citește
  };
  const antet = Buffer.alloc(13);
  antet.writeUInt32BE(latime, 0); antet.writeUInt32BE(inaltime, 4); antet[8] = 8; antet[9] = culoare;
  const date = zlib.deflateSync(randuri);
  const fisier = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bucata('IHDR', antet),
    bucata('IDAT', date.subarray(0, 20)), bucata('IDAT', date.subarray(20)), bucata('IEND', Buffer.alloc(0))]);
  return { fisier, randuri };
}

test('titlul: Situatie Meteo + stația + ziua precedentă - ziua pozei', () => {
  assert.equal(titluPdf('TURNU MAGURELE', '2026-12-21'), 'Situatie Meteo Turnu Magurele 20.12.2026 - 21.12.2026');
  assert.equal(titluPdf('ALEXANDRIA', '2026-12-30'), 'Situatie Meteo Alexandria 29.12.2026 - 30.12.2026');
  assert.equal(titluPdf('ROSIORII DE VEDE', '2026-12-30'), 'Situatie Meteo Rosiorii de Vede 29.12.2026 - 30.12.2026');
  assert.equal(titluPdf('VIDELE', '2026-12-30'), 'Situatie Meteo Videle 29.12.2026 - 30.12.2026');
});

test('doar pozele de la 07:00 (și cele vechi) au numele oficial', () => {
  const p = (ora) => ({ statie: 'VIDELE', ora });
  assert.equal(numePdf('2026-12-30', p('07:00')), 'Situatie Meteo Videle 29.12.2026 - 30.12.2026');
  assert.equal(numePdf('2026-12-30', p('05:00')), 'Situatie Meteo Videle 29.12.2026 - 30.12.2026 ora 05.00');
  assert.equal(numePdf('2026-12-28', p('04:00'), true), 'Situatie Meteo Videle 27.12.2026 - 28.12.2026');
});

test('ziua precedentă peste lună, an, an bisect și schimbarea orei', () => {
  assert.equal(dataCuPuncte('2027-01-01', -1), '31.12.2026');
  assert.equal(dataCuPuncte('2027-03-01', -1), '28.02.2027');
  assert.equal(dataCuPuncte('2028-03-01', -1), '29.02.2028');
  assert.equal(dataCuPuncte('2027-03-28', -1), '27.03.2027');
  assert.equal(dataCuPuncte('2027-10-31', -1), '30.10.2027');
  assert.equal(dataCuPuncte('2027-11-01', -1), '31.10.2027');
});

test('toate stațiile robotului au nume pentru PDF', () => {
  for (const s of require('../scripts/capture').STATII) assert.match(titluPdf(s.nume, '2026-12-21'), /^Situatie Meteo /);
});

test('PDF-ul conține exact pixelii pozei și un tabel de obiecte corect', () => {
  const { fisier, randuri } = png(16, 9);
  const pdf = pdfDinPng(fisier, 'Situatie Meteo Test 1');
  const text = pdf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.endsWith('%%EOF\n'));
  assert.match(text, /\/Title \(Situatie Meteo Test 1\)/);
  assert.match(text, /\/Width 16 \/Height 9 /);

  const tabel = Number(/startxref\n(\d+)\n/.exec(text)[1]);
  assert.equal(text.slice(tabel, tabel + 4), 'xref');
  const pozitii = [...text.slice(tabel).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  assert.equal(pozitii.length, 6);
  pozitii.forEach((p, i) => assert.ok(text.startsWith(`${i + 1} 0 obj\n`, p)));

  const flux = text.indexOf('stream\n', pozitii[4]) + 7;
  const lungime = Number(/\/Length (\d+) >>/.exec(text.slice(pozitii[4], flux))[1]);
  assert.deepEqual(zlib.inflateSync(pdf.subarray(flux, flux + lungime)), randuri);
});

test('site-ul primește PDF-urile, iar o poză stricată nu le oprește pe celelalte', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  try {
    const folder = path.join(site, 'capturi', '2027-01-01');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'Videle.png'), png(16, 9).fisier);
    fs.writeFileSync(path.join(folder, 'Alexandria.png'), png(16, 9, 6).fisier);
    const index = path.join(site, 'capturi', 'index.json');
    fs.writeFileSync(index, JSON.stringify({ actualizat: 'A', zile: [{ zi: '2027-01-01', poze: [
      { statie: 'VIDELE', ora: '07:00', fisier: 'Videle.png', principala: true },
      { statie: 'ALEXANDRIA', ora: '07:00', fisier: 'Alexandria.png' }] }] }));

    const { facute, erori } = adaugaPdfuri(site);
    assert.equal(facute, 1);
    assert.equal(erori.length, 1);
    const nou = JSON.parse(fs.readFileSync(index, 'utf8'));
    assert.equal(nou.actualizat, 'A');
    assert.equal(nou.zile[0].poze[0].pdf, 'Videle.pdf');
    assert.equal(nou.zile[0].poze[0].numePdf, 'Situatie Meteo Videle 31.12.2026 - 01.01.2027.pdf');
    assert.ok(!('pdf' in nou.zile[0].poze[1]));
    assert.ok(fs.existsSync(path.join(folder, 'Videle.pdf')));
    assert.ok(fs.existsSync(path.join(folder, nou.zile[0].zip)));
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});

test('site fără poze: nu dă eroare', () => {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  fs.mkdirSync(path.join(site, 'capturi'));
  fs.writeFileSync(path.join(site, 'capturi', 'index.json'), '{"zile":[]}');
  assert.deepEqual(adaugaPdfuri(site), { facute: 0, erori: [] });
  fs.rmSync(site, { recursive: true, force: true });
});
