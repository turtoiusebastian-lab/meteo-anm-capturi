// Șterge zilele mai vechi decât limita și scrie capturi/index.json,
// lista pe care o citește aplicația.
const fs = require('fs');
const path = require('path');

const ZILE_PASTRATE = parseInt(process.env.ZILE_PASTRATE || '30', 10);

function construiesteIndex(arhiva) {
  const capturi = path.join(arhiva, 'capturi');
  fs.mkdirSync(capturi, { recursive: true });

  let zile = fs.readdirSync(capturi)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(path.join(capturi, d, 'info.json')))
    .sort()
    .reverse();

  for (const vechi of zile.slice(ZILE_PASTRATE)) {
    fs.rmSync(path.join(capturi, vechi), { recursive: true, force: true });
    console.log('Șters (prea vechi):', vechi);
  }
  zile = zile.slice(0, ZILE_PASTRATE);

  const index = {
    actualizat: new Date().toISOString(),
    zile: zile.map((d) => JSON.parse(fs.readFileSync(path.join(capturi, d, 'info.json'), 'utf8'))),
  };
  fs.writeFileSync(path.join(capturi, 'index.json'), JSON.stringify(index, null, 2));
  console.log(`index.json: ${zile.length} zile`);
}

if (require.main === module) construiesteIndex(path.resolve(process.argv[2] || 'arhiva'));
module.exports = { construiesteIndex };
