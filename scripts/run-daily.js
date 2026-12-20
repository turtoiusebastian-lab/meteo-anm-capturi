// Robotul zilnic. Pozele trebuie făcute între 02:30 și 05:00 (ora României).
//
// GitHub pornește rulările programate cu întârzieri imprevizibile (am văzut 5–6 ore),
// așa că robotul pornește de seara și „stă de veghe”:
//   node scripts/run-daily.js planifica <arhiva>
//       Așteaptă până la ora pozelor (04:40). O rulare GitHub poate dura cel mult 6 ore,
//       deci dacă e prea mult de așteptat, doarme 4 ore și cere o rulare nouă, care continuă.
//       Scrie în GITHUB_OUTPUT: actiune=captureaza | relanseaza | nimic
//   node scripts/run-daily.js captureaza <arhiva>
//       Face pozele (cu reîncercări până la 05:00 dacă ANM nu a publicat datele de la 04:00)
//       și actualizează arhiva.
//
// Variabile opționale:
//   FORTEAZA=1        face pozele chiar dacă există deja pentru azi
//   FARA_ASTEPTARE=1  nu așteaptă și nu reîncearcă (pentru rulări manuale)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { STATII, captureazaToate } = require('./capture');
const { construiesteIndex } = require('./build-index');

const TINTA = 4 * 60 + 40;          // 04:40 – ora la care facem pozele
const LIMITA = 5 * 60;              // 05:00 – cel târziu
const LIMITA_INTARZIERE = 12 * 60;  // după 12:00 nu mai facem poze întârziate pentru azi
const ORA_DATE_ASTEPTATA = 4;       // ANM afișează datele de la 04:00 în jurul orei 04:15
const PAUZA_REINCERCARE_MIN = 4;
const MAX_SOMN_O_RULARE_MIN = 5 * 60;   // o rulare GitHub are voie cel mult 6 ore
const SOMN_INAINTE_DE_RELANSARE_MIN = 4 * 60;
const MAX_VEGHE_MIN = 8 * 60;       // pornită cu mai mult de 8 ore înainte: nu facem nimic

const somn = (ms) => new Promise((r) => setTimeout(r, ms));
const doua = (n) => String(n).padStart(2, '0');

function acumBucuresti() {
  const parti = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const v = Object.fromEntries(parti.map((p) => [p.type, p.value]));
  const t = { an: v.year, luna: v.month, zi: v.day, ora: +v.hour, minut: +v.minute, secunda: +v.second };
  t.minuteZi = t.ora * 60 + t.minut + t.secunda / 60;
  t.ziIso = `${t.an}-${t.luna}-${t.zi}`;   // 2026-12-20 (numele folderului)
  t.ziAnm = `${t.zi}-${t.luna}-${t.an}`;   // 20-12-2026 (cum scrie ANM)
  t.text = `${doua(t.ora)}:${doua(t.minut)}`;
  return t;
}

function scrieRezultat(actiune) {
  console.log(`Acțiune: ${actiune}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `actiune=${actiune}\n`);
}

// Ziua e gata dacă are toate pozele, cu datele ANM de azi de la ora 04:00 încoace.
function ziCompleta(arhiva, t) {
  const folder = path.join(arhiva, 'capturi', t.ziIso);
  if (!STATII.every((s) => fs.existsSync(path.join(folder, `${s.fisier}.png`)))) return false;
  try {
    const info = JSON.parse(fs.readFileSync(path.join(folder, 'info.json'), 'utf8'));
    return info.statii.length === STATII.length &&
      info.statii.every((r) => r.data === t.ziAnm && parseInt(r.ora, 10) >= ORA_DATE_ASTEPTATA);
  } catch (e) { return false; }
}

async function planifica(arhiva) {
  const t = acumBucuresti();
  let minutePana;
  if (t.minuteZi < TINTA) {
    minutePana = TINTA - t.minuteZi;
  } else if (t.minuteZi < LIMITA) {
    return scrieRezultat(ziCompleta(arhiva, t) ? 'nimic' : 'captureaza');
  } else if (!ziCompleta(arhiva, t) && t.minuteZi < LIMITA_INTARZIERE) {
    console.warn(`Atenție: pozele de azi lipsesc și e deja ${t.text}. Le fac acum (vor fi marcate ca întârziate).`);
    return scrieRezultat('captureaza');
  } else {
    minutePana = 24 * 60 - t.minuteZi + TINTA;   // mâine la 04:40
  }

  console.log(`Este ${t.text} ora României. Până la 04:40 mai sunt ${Math.round(minutePana)} minute.`);
  if (minutePana > MAX_VEGHE_MIN) {
    console.log('E prea devreme pentru a începe veghea. O pornire programată ulterioară o va începe.');
    return scrieRezultat('nimic');
  }
  if (minutePana > MAX_SOMN_O_RULARE_MIN) {
    console.log(`Dorm ${SOMN_INAINTE_DE_RELANSARE_MIN} minute, apoi pornesc o rulare nouă care continuă veghea.`);
    await somn(SOMN_INAINTE_DE_RELANSARE_MIN * 60000);
    return scrieRezultat('relanseaza');
  }
  console.log(`Aștept până la 04:40 (${Math.round(minutePana)} minute)...`);
  await somn(minutePana * 60000);
  return scrieRezultat('captureaza');
}

async function captureaza(arhiva) {
  let t = acumBucuresti();
  const capturi = path.join(arhiva, 'capturi');
  const folderZi = path.join(capturi, t.ziIso);

  if (ziCompleta(arhiva, t) && !process.env.FORTEAZA) {
    console.log(`Pozele pentru ${t.ziIso} există deja. Nu fac nimic.`);
    return;
  }

  const temp = path.join(arhiva, '.temp-' + t.ziIso);
  let rezultate;
  let facutLa;
  for (;;) {
    fs.rmSync(temp, { recursive: true, force: true });
    facutLa = acumBucuresti();
    rezultate = await captureazaToate(temp);
    const actuale = rezultate.every((r) => r.data === t.ziAnm && parseInt(r.ora, 10) >= ORA_DATE_ASTEPTATA);
    if (actuale || process.env.FARA_ASTEPTARE) break;
    const acum = acumBucuresti();
    if (acum.minuteZi + PAUZA_REINCERCARE_MIN + 2 > LIMITA) {
      console.warn(`ANM arată încă datele de la ${rezultate[0].ora}, iar ora 05:00 se apropie. Păstrez aceste poze.`);
      break;
    }
    console.log(`ANM arată încă ${rezultate[0].data} ora ${rezultate[0].ora}. Reîncerc în ${PAUZA_REINCERCARE_MIN} minute...`);
    await somn(PAUZA_REINCERCARE_MIN * 60000);
  }

  const info = {
    zi: t.ziIso,
    facutLa: `${facutLa.ziIso} ${facutLa.text}`,
    statii: rezultate,
  };
  fs.writeFileSync(path.join(temp, 'info.json'), JSON.stringify(info, null, 2));

  // Arhivă ZIP cu toate cele 4 poze, pentru descărcare dintr-un singur click.
  const fisiere = rezultate.map((r) => path.join(temp, r.fisier));
  execFileSync('zip', ['-q', '-j', path.join(temp, `ANM_${t.ziIso}.zip`), ...fisiere]);

  fs.rmSync(folderZi, { recursive: true, force: true });
  fs.mkdirSync(capturi, { recursive: true });
  fs.renameSync(temp, folderZi);
  console.log(`Gata: ${folderZi} (poze făcute la ${info.facutLa}, date ANM de la ora ${rezultate[0].ora})`);

  construiesteIndex(arhiva);
}

async function main() {
  const [comanda, arhivaArg] = process.argv.slice(2);
  const arhiva = path.resolve(arhivaArg || 'arhiva');
  if (comanda === 'planifica') return planifica(arhiva);
  if (comanda === 'captureaza') return captureaza(arhiva);
  console.error('Folosire: node scripts/run-daily.js planifica|captureaza <arhiva>');
  process.exit(2);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { acumBucuresti, ziCompleta };
