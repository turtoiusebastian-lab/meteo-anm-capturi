// Face ordine în arhivă și scrie capturi/index.json, lista pe care o citește aplicația.
//   - ultimele ZILE_COMPLETE zile: toate pozele;
//   - până la ZILE_PASTRATE zile: doar poza principală a fiecărei baze (cea de la 07:00);
//   - zilele mai vechi se șterg.
const fs = require('fs');
const path = require('path');
const { ORA_PRINCIPALA, oraDin } = require('./program');

const ZILE_PASTRATE = parseInt(process.env.ZILE_PASTRATE || '30', 10);
const ZILE_COMPLETE = parseInt(process.env.ZILE_COMPLETE || '5', 10);

// Zilele de până la 29 decembrie 2026 au o singură poză pe bază, în alt format.
function citesteZi(folder) {
  const info = JSON.parse(fs.readFileSync(path.join(folder, 'info.json'), 'utf8'));
  if (!info.statii) return info;
  const { statii, facutLa, poze, ...rest } = info;
  return { ...rest, vechi: true,
    poze: [...statii.map((s) => ({ ...s, facutLa: (facutLa || '').slice(11, 16) })), ...(poze || [])] };
}

// Poza principală: prima de la 07:00; dacă lipsește, prima de după; altfel cea mai recentă.
function pozaPrincipala(poze) {
  const dupaOra = [...poze].sort((a, b) => (a.ora + a.facutLa).localeCompare(b.ora + b.facutLa));
  return dupaOra.find((p) => oraDin(p.ora) >= ORA_PRINCIPALA)
    || dupaOra.find((p) => p.ora === dupaOra[dupaOra.length - 1].ora);
}

function construiesteIndex(arhiva) {
  const capturi = path.join(arhiva, 'capturi');
  fs.mkdirSync(capturi, { recursive: true });
  const toate = fs.readdirSync(capturi)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(capturi, d, 'info.json')))
    .sort().reverse();

  for (const vechi of toate.slice(ZILE_PASTRATE)) {
    fs.rmSync(path.join(capturi, vechi), { recursive: true, force: true });
    console.log('Șters (prea vechi):', vechi);
  }

  const zile = toate.slice(0, ZILE_PASTRATE).map((d, i) => {
    const folder = path.join(capturi, d);
    const zi = citesteZi(folder);
    const statii = [...new Set(zi.poze.map((p) => p.statie))];
    const principale = new Set(statii.map((s) => pozaPrincipala(zi.poze.filter((p) => p.statie === s))));
    zi.poze = zi.poze.filter((p) => i < ZILE_COMPLETE || principale.has(p))
      .map((p) => { const { principala, ...rest } = p; return principale.has(p) ? { ...rest, principala: true } : rest; });
    const pastrate = new Set(['info.json', ...zi.poze.map((p) => p.fisier)]);
    for (const f of fs.readdirSync(folder)) if (!pastrate.has(f)) fs.rmSync(path.join(folder, f), { recursive: true, force: true });
    fs.writeFileSync(path.join(folder, 'info.json'), JSON.stringify(zi, null, 2));
    return zi;
  });

  fs.writeFileSync(path.join(capturi, 'index.json'), JSON.stringify({ actualizat: new Date().toISOString(), zile }, null, 2));
  console.log(`index.json: ${zile.length} zile`);
}

if (require.main === module) construiesteIndex(path.resolve(process.argv[2] || 'arhiva'));
module.exports = { construiesteIndex, citesteZi, pozaPrincipala };
