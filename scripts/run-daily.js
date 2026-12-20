// Rularea zilnică: așteaptă ora 05:00 (ora României), face capturile,
// verifică să fie datele de azi, apoi actualizează arhiva.
//
// Rulare: node scripts/run-daily.js <folderArhiva>
// Variabile opționale:
//   FORTEAZA=1        face capturile acum, chiar dacă există deja pentru azi
//   FARA_ASTEPTARE=1  nu mai așteaptă ora 05:00
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { STATII, captureazaToate } = require('./capture');
const { construiesteIndex } = require('./build-index');

const ORA_PORNIRE = 5;          // 05:00 ora României
const ORA_DATE_ASTEPTATA = 4;   // la 05:00, ANM afișează datele de la 04:00
const MAX_ASTEPTARE_DATE_MIN = 45;
const PAUZA_REINCERCARE_MIN = 5;
const MAX_ASTEPTARE_ORE = 5;   // o rulare GitHub poate dura cel mult 6 ore

const somn = (ms) => new Promise((r) => setTimeout(r, ms));

function acumBucuresti() {
  const parti = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const v = Object.fromEntries(parti.map((p) => [p.type, p.value]));
  return { an: v.year, luna: v.month, zi: v.day, ora: +v.hour, minut: +v.minute, secunda: +v.second };
}

// Ziua e gata doar dacă are toate pozele și ele arată datele de azi de la ora 04:00 încoace
// (o rulare manuală făcută noaptea nu trebuie să împiedice pozele de la 05:00).
function capturiComplete(folder, ziAnm) {
  if (!STATII.every((s) => fs.existsSync(path.join(folder, `${s.fisier}.png`)))) return false;
  try {
    const info = JSON.parse(fs.readFileSync(path.join(folder, 'info.json'), 'utf8'));
    return info.statii.length === STATII.length &&
      info.statii.every((r) => r.data === ziAnm && parseInt(r.ora, 10) >= ORA_DATE_ASTEPTATA);
  } catch (e) { return false; }
}

async function main() {
  const arhiva = path.resolve(process.argv[2] || 'arhiva');
  const capturi = path.join(arhiva, 'capturi');

  // GitHub pornește robotul cu întârzieri care pot ajunge la câteva ore, așa că
  // îl pornim din timp, în timpul nopții, iar el așteaptă singur până la 05:00.
  let t = acumBucuresti();
  if (!process.env.FARA_ASTEPTARE) {
    const secundeAcum = t.ora * 3600 + t.minut * 60 + t.secunda;
    let secundePana = ORA_PORNIRE * 3600 - secundeAcum;          // până la 05:00 azi
    if (t.ora >= 20) secundePana += 24 * 3600;                    // seara: 05:00 mâine
    if (secundePana > MAX_ASTEPTARE_ORE * 3600) {
      console.log(`Este ${t.ora}:${String(t.minut).padStart(2, '0')} ora României, prea devreme. Las o pornire ulterioară să facă pozele.`);
      return;
    }
    if (secundePana > 0) {
      console.log(`Aștept ${Math.ceil(secundePana / 60)} minute, până la 05:00 ora României...`);
      await somn(secundePana * 1000);
      t = acumBucuresti();
    } else if (t.ora >= ORA_PORNIRE + 1) {
      console.warn(`Atenție: GitHub a pornit robotul abia la ${t.ora}:${String(t.minut).padStart(2, '0')}.`);
    }
  }

  const zi = `${t.an}-${t.luna}-${t.zi}`;
  const ziAnm = `${t.zi}-${t.luna}-${t.an}`;
  const folderZi = path.join(capturi, zi);

  if (capturiComplete(folderZi, ziAnm) && !process.env.FORTEAZA) {
    console.log(`Capturile pentru ${zi} există deja. Nu fac nimic.`);
    return;
  }

  // Facem capturile într-un folder temporar și le mutăm doar dacă au reușit toate.
  const temp = path.join(arhiva, '.temp-' + zi);
  const inceput = Date.now();
  let rezultate;
  for (;;) {
    fs.rmSync(temp, { recursive: true, force: true });
    rezultate = await captureazaToate(temp);
    const actuale = rezultate.every((r) => r.data === ziAnm && parseInt(r.ora, 10) >= ORA_DATE_ASTEPTATA);
    if (actuale || process.env.FARA_ASTEPTARE) break;
    const minute = (Date.now() - inceput) / 60000;
    if (minute + PAUZA_REINCERCARE_MIN > MAX_ASTEPTARE_DATE_MIN) {
      console.warn('ANM încă nu a publicat datele de la 04:00. Păstrez ce este afișat acum.');
      break;
    }
    console.log(`ANM arată încă ${rezultate[0].data} ora ${rezultate[0].ora}. Reîncerc în ${PAUZA_REINCERCARE_MIN} minute...`);
    await somn(PAUZA_REINCERCARE_MIN * 60000);
  }

  t = acumBucuresti();
  const info = {
    zi,
    facutLa: `${t.an}-${t.luna}-${t.zi} ${String(t.ora).padStart(2, '0')}:${String(t.minut).padStart(2, '0')}`,
    statii: rezultate,
  };
  fs.writeFileSync(path.join(temp, 'info.json'), JSON.stringify(info, null, 2));

  // Arhivă ZIP cu toate cele 4 poze, pentru descărcare dintr-un singur click.
  const fisiere = rezultate.map((r) => r.fisier);
  execFileSync('zip', ['-q', '-j', path.join(temp, `ANM_${zi}.zip`), ...fisiere.map((f) => path.join(temp, f))]);

  fs.rmSync(folderZi, { recursive: true, force: true });
  fs.mkdirSync(capturi, { recursive: true });
  fs.renameSync(temp, folderZi);
  console.log(`Gata: ${folderZi}`);

  construiesteIndex(arhiva);
}

main().catch((e) => { console.error(e); process.exit(1); });
