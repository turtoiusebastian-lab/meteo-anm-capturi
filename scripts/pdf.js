// Face câte un PDF pentru fiecare poză din site, la fiecare publicare:
//   node scripts/pdf.js <folder-site>
// Citește <folder-site>/capturi/index.json, pune lângă fiecare poză PDF-ul ei și scrie
// în index.json, la fiecare poză, câmpurile "pdf" (fișierul) și "numePdf" (numele la descărcare).
// Face și câte un ZIP pe zi, cu poza principală a fiecărei baze.
//
// PDF-urile nu se țin în arhivă (ramura "capturi"): se refac din poze, deci apar și la zilele vechi.
// Dacă un PDF nu se poate face, poza se publică oricum, doar fără butonul de PDF.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ORA_PRINCIPALA, oraDin } = require('./program');

// Cum apare numele stației în titlu (fără diacritice, ca pe site-ul ANM).
const NUME_IN_TITLU = {
  'ALEXANDRIA': 'Alexandria',
  'ROSIORII DE VEDE': 'Rosiorii de Vede',
  'VIDELE': 'Videle',
  'TURNU MAGURELE': 'Turnu Magurele',
};

// Pagina din PDF-ul model: A4 culcat, poza centrată, cu 1 cm liber în stânga și în dreapta.
const PAGINA = { latime: 841.89, inaltime: 595.28 };
const POZA = { x: 28.346, y: 104.988, latime: 785.197, inaltime: 385.298 };

const doua = (n) => String(n).padStart(2, '0');

// '2027-01-01', -1  →  '31.12.2026'
function dataCuPuncte(zi, decalaj = 0) {
  const [a, l, z] = zi.split('-').map(Number);
  const d = new Date(Date.UTC(a, l - 1, z + decalaj));
  if (Number.isNaN(d.getTime())) throw new Error('Dată greșită: ' + zi);
  return `${doua(d.getUTCDate())}.${doua(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
}

// 'Situatie Meteo Turnu Magurele 20.12.2026 - 21.12.2026' (ziua precedentă - ziua pozei)
function titluPdf(statie, zi) {
  const nume = NUME_IN_TITLU[statie];
  if (!nume) throw new Error('Stație necunoscută: ' + statie);
  return `Situatie Meteo ${nume} ${dataCuPuncte(zi, -1)} - ${dataCuPuncte(zi)}`;
}

// Pozele de la 07:00 au numele oficial; la celelalte ore adăugăm ora, ca să nu se încurce.
function numePdf(zi, poza, vechi) {
  const oficial = vechi || oraDin(poza.ora) === ORA_PRINCIPALA;
  return titluPdf(poza.statie, zi) + (oficial ? '' : ` ora ${poza.ora.replace(':', '.')}`);
}

// Scoate din PNG dimensiunile și pixelii comprimați. PDF-ul folosește aceeași compresie,
// deci poza intră în PDF exact cum e, fără pierdere de calitate.
function citestePng(png) {
  if (png.length < 33 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('Fișierul nu e PNG');
  let antet = null;
  let gata = false;
  const bucati = [];
  for (let p = 8; p + 12 <= png.length;) {
    const lungime = png.readUInt32BE(p);
    const tip = png.toString('latin1', p + 4, p + 8);
    const date = png.subarray(p + 8, p + 8 + lungime);
    if (tip === 'IHDR') {
      antet = { latime: date.readUInt32BE(0), inaltime: date.readUInt32BE(4) };
      const [biti, culoare, , , intretesut] = date.subarray(8);
      if (biti !== 8 || culoare !== 2 || intretesut) {
        throw new Error(`Tip de PNG nepotrivit (biți ${biti}, culoare ${culoare}, întrețesut ${intretesut})`);
      }
    } else if (tip === 'IDAT') bucati.push(date);
    else if (tip === 'IEND') { gata = true; break; }
    p += 12 + lungime;
  }
  if (!antet || !gata || !bucati.length) throw new Error('PNG incomplet');
  return { ...antet, pixeli: Buffer.concat(bucati) };
}

function pdfDinPng(png, titlu) {
  const { latime, inaltime, pixeli } = citestePng(png);
  const text = `(${titlu.replace(/[\\()]/g, '\\$&')})`;
  const desen = `q\n${POZA.latime} 0 0 ${POZA.inaltime} ${POZA.x} ${POZA.y} cm\n/Poza Do\nQ\n`;
  const obiecte = [
    ['<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGINA.latime} ${PAGINA.inaltime}] ` +
      '/Resources << /XObject << /Poza 5 0 R >> >> /Contents 4 0 R >>'],
    [`<< /Length ${desen.length} >>`, Buffer.from(desen, 'latin1')],
    [`<< /Type /XObject /Subtype /Image /Width ${latime} /Height ${inaltime} ` +
      '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode ' +
      `/DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${latime} >> ` +
      `/Length ${pixeli.length} >>`, pixeli],
    [`<< /Title ${text} /Producer (Meteo ANM) >>`],
  ];

  const parti = [];
  let pozitie = 0;
  const scrie = (x) => {
    const b = Buffer.isBuffer(x) ? x : Buffer.from(x, 'latin1');
    parti.push(b);
    pozitie += b.length;
  };
  scrie('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const pozitii = obiecte.map(([dictionar, flux], i) => {
    const inceput = pozitie;
    scrie(`${i + 1} 0 obj\n${dictionar}\n`);
    if (flux) { scrie('stream\n'); scrie(flux); scrie('\nendstream\n'); }
    scrie('endobj\n');
    return inceput;
  });
  const tabel = pozitie;
  scrie(`xref\n0 ${obiecte.length + 1}\n0000000000 65535 f \n`);
  for (const p of pozitii) scrie(`${String(p).padStart(10, '0')} 00000 n \n`);
  scrie(`trailer\n<< /Size ${obiecte.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${tabel}\n%%EOF\n`);
  return Buffer.concat(parti);
}

// Face PDF-urile pentru toate zilele din site. Întoarce câte a făcut și ce nu a mers.
function adaugaPdfuri(site) {
  const capturi = path.join(site, 'capturi');
  const caleIndex = path.join(capturi, 'index.json');
  const index = JSON.parse(fs.readFileSync(caleIndex, 'utf8'));
  const rezultat = { facute: 0, erori: [] };
  for (const zi of index.zile || []) {
    for (const s of zi.poze) {
      delete s.pdf;
      delete s.numePdf;
      try {
        const titlu = numePdf(zi.zi, s, zi.vechi);
        const folder = path.join(capturi, zi.zi);
        const fisier = s.fisier.replace(/\.png$/i, '') + '.pdf';
        fs.writeFileSync(path.join(folder, fisier), pdfDinPng(fs.readFileSync(path.join(folder, s.fisier)), titlu));
        s.pdf = fisier;
        s.numePdf = `${titlu}.pdf`;
        rezultat.facute++;
      } catch (e) {
        rezultat.erori.push(`${zi.zi} ${s.statie}: ${e.message}`);
      }
    }
    delete zi.zip;
    try {
      const folder = path.join(capturi, zi.zi);
      const principale = zi.poze.filter((p) => p.principala).map((p) => path.join(folder, p.fisier));
      const zip = `ANM_${zi.zi}.zip`;
      fs.rmSync(path.join(folder, zip), { force: true });
      if (principale.length) {
        execFileSync('zip', ['-q', '-0', '-j', path.join(folder, zip), ...principale]);
        zi.zip = zip;
      }
    } catch (e) { rezultat.erori.push(`${zi.zi} ZIP: ${e.message}`); }
  }
  fs.writeFileSync(caleIndex, JSON.stringify(index, null, 2));
  return rezultat;
}

if (require.main === module) {
  const { facute, erori } = adaugaPdfuri(path.resolve(process.argv[2] || '_site'));
  console.log(`PDF-uri făcute: ${facute}`);
  for (const e of erori) console.log(`::warning::Fișier lipsă – ${e}`);
}
module.exports = { dataCuPuncte, titluPdf, numePdf, pdfDinPng, adaugaPdfuri };
