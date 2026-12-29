// Programul pozelor și deciziile robotului (fără rețea sau fișiere, ca să poată fi testate).
//
// Ora unei poze este ora afișată de ANM în poză, nu ora la care e făcută: datele de la 07:00
// apar pe site la câteva minute după 07:00 și rămân până apar cele de la 08:00.

const PROGRAM = { 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 4 };   // ora ANM → câte poze pentru fiecare bază
const ORA_PRINCIPALA = 7;
const PAUZA_INTRE_POZE_MIN = 8;     // între două poze de la aceeași oră
const INCEPUT = 2 * 60;             // 02:00
const SFARSIT = 8 * 60 + 25;        // 08:25 – până atunci dispar sigur datele de la 07:00
const LIMITA_REZERVA = 12 * 60;     // fără poză de la 07:00, luăm până la 12:00 ce arată ANM
const MAX_VEGHE_MIN = 8 * 60;       // nu începem veghea cu mai mult de 8 ore înainte de 02:00

// O rulare GitHub ține cel mult 6 ore; robotul își cheamă din timp înlocuitorul.
const VARSTA_SCHIMB_MIN = 4 * 60;
const VARSTA_MAXIMA_MIN = 5 * 60 + 35;

const doua = (n) => String(n).padStart(2, '0');

function oraRomaniei(moment = new Date()) {
  const v = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(moment).map((p) => [p.type, p.value]));
  return {
    minute: +v.hour * 60 + +v.minute,
    zi: `${v.year}-${v.month}-${v.day}`,     // numele folderului
    ziAnm: `${v.day}-${v.month}-${v.year}`,  // cum scrie ANM
    text: `${v.hour}:${v.minute}`,
  };
}

const inMinute = (text) => { const [o, m] = text.split(':').map(Number); return o * 60 + m; };
const oraDin = (text) => parseInt(text, 10);

// Ce stații trebuie fotografiate acum. publicate = { STATIE: { data, ora } }; poze = pozele zilei.
function deFacut(numeStatii, publicate, poze, acum, program = PROGRAM) {
  return numeStatii.filter((statie) => {
    const p = publicate[statie];
    if (!p || p.data !== acum.ziAnm) return false;
    const ora = oraDin(p.ora);
    const alei = poze.filter((x) => x.statie === statie);
    const laOra = alei.filter((x) => x.ora === p.ora);
    if (program[ora]) {
      if (laOra.length >= program[ora]) return false;
      const ultima = Math.max(-Infinity, ...laOra.map((x) => inMinute(x.facutLa)));
      return acum.minute - ultima >= PAUZA_INTRE_POZE_MIN;
    }
    // Rezervă: a trecut ora 07:00 și baza nu are nicio poză de atunci încoace.
    return ora > ORA_PRINCIPALA && acum.minute < LIMITA_REZERVA && !alei.some((x) => oraDin(x.ora) >= ORA_PRINCIPALA);
  });
}

const totulGata = (numeStatii, poze) => numeStatii.every((s) =>
  poze.filter((x) => x.statie === s && oraDin(x.ora) === ORA_PRINCIPALA).length >= PROGRAM[ORA_PRINCIPALA]);

// Ce face robotul mai departe. varsta = de câte minute merge rularea.
//   { fa: 'verifica' }        întreabă ANM și fă pozele care lipsesc, apoi decide din nou
//   { fa: 'asteapta', minute }
//   { fa: 'schimb' }          pornește o rulare nouă și oprește-te
//   { fa: 'stop' }
function ceUrmeaza(acum, varsta, gata) {
  const m = acum.minute;
  if (m >= INCEPUT && m < SFARSIT) {
    if (gata) return { fa: 'stop' };
    const nuAjungePanaLaCapat = varsta + (SFARSIT - m) > VARSTA_MAXIMA_MIN;
    if (nuAjungePanaLaCapat) {
      // O rulare pornită acum ar ajunge până la capăt? Atunci schimbăm imediat, cât e liniște.
      if (SFARSIT - m <= VARSTA_MAXIMA_MIN - 5 || varsta >= VARSTA_SCHIMB_MIN) return { fa: 'schimb' };
    }
    return { fa: 'verifica' };
  }
  if (m >= SFARSIT && m < LIMITA_REZERVA) return { fa: gata ? 'stop' : 'rezerva' };
  const pana = (INCEPUT - m + 24 * 60) % (24 * 60);
  if (pana > MAX_VEGHE_MIN) return { fa: 'stop' };
  if (varsta >= VARSTA_SCHIMB_MIN) return { fa: 'schimb' };
  return { fa: 'asteapta', minute: Math.min(pana, VARSTA_SCHIMB_MIN - varsta) };
}

module.exports = { PROGRAM, ORA_PRINCIPALA, oraRomaniei, deFacut, totulGata, ceUrmeaza, oraDin, doua };
