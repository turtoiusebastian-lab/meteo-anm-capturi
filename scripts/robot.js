// Robotul de noapte: node scripts/robot.js <arhiva>
//
// Stă de veghe până la 02:00, apoi întreabă ANM din minut în minut ce oră a publicat și face
// pozele din program (scripts/program.js): câte una la 02–06 și patru la 07:00, pentru fiecare bază.
// După fiecare rundă salvează arhiva pe ramura "capturi" și cere publicarea site-ului.
//
// Totul se decide din ceas și din ce există deja în arhivă, deci orice rulare poate continua
// de unde a rămas alta. GitHub ține la rând o singură rulare în așteptare: dacă cea activă cade,
// intră imediat următoarea.
//
// Variabile: GITHUB_REPOSITORY, GH_TOKEN (fără ele nu salvează și nu publică),
//   PROGRAM_PROBA="11:1,12:2" – face acum pozele pentru orele date, apoi se oprește (test manual).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { STATII, captureazaStatii, orePublicate } = require('./capture');
const { construiesteIndex, citesteZi } = require('./build-index');
const { ORA_PRINCIPALA, PROGRAM, oraRomaniei, deFacut, totulGata, ceUrmeaza, oraDin } = require('./program');

const REPO = process.env.GITHUB_REPOSITORY;
const TOKEN = process.env.GH_TOKEN;
const NUME = STATII.map((s) => s.nume);
const PORNIT = Date.now();
const somn = (minute) => new Promise((r) => setTimeout(r, minute * 60000));
const varsta = () => (Date.now() - PORNIT) / 60000;

function pozeleZilei(arhiva, zi) {
  const folder = path.join(arhiva, 'capturi', zi);
  return fs.existsSync(path.join(folder, 'info.json')) ? citesteZi(folder) : { zi, poze: [] };
}

async function deTreiOri(ce, functie) {
  for (let i = 1; ; i++) {
    try { return await functie(); } catch (e) {
      console.error(`${ce}: încercarea ${i} a eșuat: ${String(e.message).replaceAll(TOKEN || '\0', '***')}`);
      if (i === 3) return null;
      await somn(0.25);
    }
  }
}

const porneste = (workflow, campuri = []) => deTreiOri('Pornire ' + workflow, () => {
  if (!REPO || !TOKEN) return console.log(`(local) aș porni ${workflow}`);
  execFileSync('gh', ['api', '-X', 'POST', `repos/${REPO}/actions/workflows/${workflow}/dispatches`, '-f', 'ref=main', ...campuri],
    { stdio: ['ignore', 'inherit', 'pipe'], timeout: 60000 });
});

// Un singur commit pe ramura "capturi", ca depozitul să nu crească la nesfârșit.
// Git trimite doar pozele noi, pentru că restul există deja pe server.
const salveazaArhiva = (arhiva) => deTreiOri('Salvare', () => {
  if (!REPO || !TOKEN) return console.log('(local) nu salvez pe GitHub');
  const git = (...a) => execFileSync('git', ['-c', 'user.name=github-actions[bot]',
    '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', ...a],
  { cwd: arhiva, encoding: 'utf8', timeout: 240000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('add', '-A');
  const commit = git('commit-tree', git('write-tree'), '-m', `Poze actualizate ${oraRomaniei().zi} ${oraRomaniei().text}`);
  git('push', '-q', '--force', `https://x-access-token:${TOKEN}@github.com/${REPO}.git`, `${commit}:refs/heads/capturi`);
});

// O rundă: ce arată ANM acum și ce poze lipsesc. Întoarce true dacă a făcut poze noi.
async function verifica(arhiva, program) {
  const acum = oraRomaniei();
  const ziua = pozeleZilei(arhiva, acum.zi);
  let publicate;
  try { publicate = await orePublicate(); } catch (e) {
    // Lista nu se poate citi: încercăm direct pagina, iar ora reală o verifică poza.
    console.error('Nu pot citi lista ANM: ' + e.message);
    if (acum.minute % 60 < 10) return false;
    publicate = Object.fromEntries(NUME.map((n) => [n, { data: acum.ziAnm, ora: `${acum.text.slice(0, 2)}:00` }]));
  }
  const cerute = deFacut(NUME, publicate, ziua.poze, acum, program);
  if (!cerute.length) return false;

  console.log(`${acum.text}: fac poze pentru ${cerute.map((n) => `${n} (${publicate[n].ora})`).join(', ')}`);
  const temp = path.join(arhiva, '..', '.poze-temp');
  fs.rmSync(temp, { recursive: true, force: true });
  const folder = path.join(arhiva, 'capturi', acum.zi);
  fs.mkdirSync(folder, { recursive: true });
  let noi = 0;
  for (const r of await captureazaStatii(STATII.filter((s) => cerute.includes(s.nume)), temp)) {
    // Păstrăm doar dacă ora din poză e una de care chiar avem nevoie.
    const facuta = oraRomaniei();
    if (!deFacut([r.statie], { [r.statie]: r }, ziua.poze, facuta, program).length) {
      console.log(`Nu păstrez ${r.statie}: poza arată ${r.data} ${r.ora}`);
      continue;
    }
    const nr = ziua.poze.filter((p) => p.statie === r.statie && p.ora === r.ora).length + 1;
    const fisier = `${r.fisier.replace('.png', '')}_${r.ora.replace(':', '')}_${nr}.png`;
    fs.copyFileSync(path.join(temp, r.fisier), path.join(folder, fisier));
    ziua.poze.push({ statie: r.statie, fisier, data: r.data, ora: r.ora, facutLa: facuta.text });
    noi++;
  }
  if (!noi) return false;
  fs.writeFileSync(path.join(folder, 'info.json'), JSON.stringify(ziua, null, 2));
  construiesteIndex(arhiva);
  await salveazaArhiva(arhiva);
  await porneste('publica.yml');
  return true;
}

function raport(arhiva) {
  const { poze } = pozeleZilei(arhiva, oraRomaniei().zi);
  for (const n of NUME) {
    const ore = poze.filter((p) => p.statie === n).map((p) => p.ora);
    console.log(`${n}: ${ore.join(' ') || 'nicio poză'}`);
    if (!ore.some((o) => oraDin(o) === ORA_PRINCIPALA)) console.log(`::warning::${n} nu are poză de la ora 07:00`);
  }
  // Nicio bază nu are ora 07:00: ceva e stricat, nu doar o stație nepublicată. Rularea iese cu eroare.
  if (!poze.some((p) => oraDin(p.ora) === ORA_PRINCIPALA)) throw new Error('Nicio poză de la ora 07:00 azi');
}

async function proba(arhiva, text) {
  const program = Object.fromEntries(text.split(',').map((x) => x.split(':').map(Number)));
  const ultima = Math.max(...Object.keys(program).map(Number));
  while (varsta() < 150) {
    await verifica(arhiva, program);
    const { zi, minute } = oraRomaniei();
    const { poze } = pozeleZilei(arhiva, zi);
    if (NUME.every((n) => Object.entries(program).every(([o, nr]) =>
      poze.filter((p) => p.statie === n && oraDin(p.ora) === +o).length >= nr))) break;
    if (minute > (ultima + 1) * 60 + 20) break;
    await somn(1);
  }
}

async function main() {
  const arhiva = path.resolve(process.argv[2] || 'arhiva');
  if (process.env.PROGRAM_PROBA) return proba(arhiva, process.env.PROGRAM_PROBA);
  let rezervaChemata = false;
  for (;;) {
    const acum = oraRomaniei();
    const pas = ceUrmeaza(acum, varsta(), totulGata(NUME, pozeleZilei(arhiva, acum.zi).poze));
    if (pas.fa === 'asteapta') {
      console.log(`${acum.text}: aștept ${Math.ceil(pas.minute)} minute.`);
      await somn(pas.minute + 0.1);
    } else if (pas.fa === 'schimb') {
      console.log(`${acum.text}: pornesc o rulare nouă, care continuă.`);
      if (await porneste('capturi.yml') !== null || varsta() > 340) return undefined;
      await somn(1);
    } else if (pas.fa === 'verifica') {
      // Cu puțin înainte de ora 7 mai chemăm un robot, care stă la rând ca rezervă.
      if (acum.minute >= ORA_PRINCIPALA * 60 - 10 && !rezervaChemata) {
        rezervaChemata = true;
        await porneste('capturi.yml');
      }
      await verifica(arhiva, PROGRAM).catch((e) => console.error('Rundă eșuată: ' + e.stack));
      await somn(1);
    } else {
      if (pas.fa === 'rezerva') await verifica(arhiva, PROGRAM);
      if (acum.minute < 12 * 60) raport(arhiva);
      console.log(`${acum.text}: gata.`);
      return undefined;
    }
  }
}

if (require.main === module) main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
module.exports = { verifica };
